<?php

/*
 * Copyright (c) 2025 Luis Satsuma
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

namespace App\Http\Controllers;

use App\Lib\DiscordApi;
use App\Models\User;
use App\Services\DashboardGuilds;
use App\Services\DashboardJwt;
use App\Services\DashboardSuperadmin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Redirect;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class DashboardAuthController extends Controller
{
    public function publicConfig(): JsonResponse
    {
        $totalServers = null;
        $gameContent = null;
        try {
            $totalServers = (int) DB::table('servers')->where('active', true)->count();
        } catch (Throwable $error) {
            Log::warning('Could not load public dashboard server count.', ['message' => $error->getMessage()]);
        }

        try {
            $gameContent = Cache::store('redis')->remember(
                'dashboard:public:game-content-stats:v1',
                now()->addMinutes(5),
                fn (): array => $this->loadPublicGameContentStats()
            );
        } catch (Throwable $cacheError) {
            Log::warning('Could not read public game content totals from Redis.', ['message' => $cacheError->getMessage()]);
        }

        $appPath = realpath((string) config('services.bot_app_path', ''));
        $pidFile = $appPath ? $appPath.DIRECTORY_SEPARATOR.'pids'.DIRECTORY_SEPARATOR.'app.json' : '';
        $botStatus = 'unknown';
        $botVersion = null;
        if ($pidFile !== '' && is_readable($pidFile)) {
            try {
                $process = json_decode((string) file_get_contents($pidFile), true, 512, JSON_THROW_ON_ERROR);
                $heartbeat = is_array($process) ? strtotime((string) ($process['lastHeartbeatAt'] ?? '')) : false;
                $pid = is_array($process) ? filter_var($process['pid'] ?? null, FILTER_VALIDATE_INT) : false;
                $appVersion = is_array($process) ? $process['appVersion'] ?? null : null;
                $botVersion = is_string($appVersion) && $appVersion !== '' ? $appVersion : null;
                $processExists = $pid !== false && $pid !== null && $pid > 0
                    && (is_dir('/proc/'.$pid) || (function_exists('posix_kill') && @posix_kill($pid, 0)));
                $heartbeatIsFresh = $heartbeat !== false && $heartbeat >= time() - 45;
                $botStatus = $processExists || $heartbeatIsFresh ? 'online' : 'offline';
            } catch (Throwable) {
                $botStatus = 'unknown';
                $botVersion = null;
            }
        } elseif ($pidFile !== '') {
            $botStatus = 'offline';
        }

        return response()->json([
            'links' => [
                'bot_invite' => $this->httpsUrl(config('services.discord.bot_invite_url')),
                'support_invite' => $this->httpsUrl(config('services.discord.support_invite_url')),
            ],
            'stats' => [
                'bot_status' => $botStatus,
                'bot_version' => $botVersion,
                'total_servers' => $totalServers,
                'game_content' => $gameContent,
            ],
        ]);
    }

    /** @return array<string, array{game_categories: int, trivia_questions: int, hangman_words: int}> */
    private function loadPublicGameContentStats(): array
    {
        $locales = ['en-US', 'pt-BR'];
        $categories = DB::table('games_categorys')
            ->select('locale')->selectRaw('COUNT(*) AS total')
            ->whereIn('locale', $locales)->groupBy('locale')->pluck('total', 'locale');
        $questions = DB::table('trivia_questions')
            ->join('games_categorys', 'games_categorys.id', '=', 'trivia_questions.category')
            ->select('games_categorys.locale')->selectRaw('COUNT(*) AS total')
            ->whereIn('games_categorys.locale', $locales)->groupBy('games_categorys.locale')
            ->pluck('total', 'games_categorys.locale');
        $words = DB::table('hangman_words')
            ->join('games_categorys', 'games_categorys.id', '=', 'hangman_words.category')
            ->select('games_categorys.locale')->selectRaw('COUNT(*) AS total')
            ->whereIn('games_categorys.locale', $locales)->groupBy('games_categorys.locale')
            ->pluck('total', 'games_categorys.locale');

        return collect($locales)->mapWithKeys(static fn (string $locale): array => [$locale => [
            'game_categories' => (int) ($categories[$locale] ?? 0),
            'trivia_questions' => (int) ($questions[$locale] ?? 0),
            'hangman_words' => (int) ($words[$locale] ?? 0),
        ]])->all();
    }

    public function redirect(Request $request, DiscordApi $discordApi)
    {
        $clientId = (string) config('services.discord.client_id');
        $redirectUri = (string) config('services.discord.redirect');
        if ($clientId === '' || $redirectUri === '') {
            Log::error('Discord OAuth is missing client ID or callback URL.');

            return Redirect::to($this->frontendUrl().'/login?error=oauth_unavailable');
        }

        $state = Str::random(48);
        Cache::put('dashboard:oauth-state:'.$state, ['remember' => $request->boolean('remember')], now()->addMinutes(5));

        return Redirect::away($discordApi->authorizationUrl($state))->withCookie(cookie(
            'dashboard_oauth_state',
            $state,
            5,
            '/api/auth/exchange',
            null,
            request()->isSecure(),
            true,
            false,
            'lax'
        ));
    }

    public function exchangeCode(Request $request, DashboardJwt $jwt, DiscordApi $discordApi, DashboardGuilds $dashboardGuilds, DashboardSuperadmin $dashboardSuperadmin): JsonResponse
    {
        try {
            $data = $request->validate([
                'code' => ['required', 'string', 'max:2048'],
                'state' => ['required', 'string', 'max:128'],
            ]);
            [$identity, $token] = $this->exchange($request, $data['code'], $data['state'], $jwt, $discordApi, $dashboardGuilds, $dashboardSuperadmin);

            return response()->json(['token' => $token, 'user' => $identity])
                ->withCookie(cookie()->forget('dashboard_oauth_state', '/api/auth/exchange'));
        } catch (ValidationException $error) {
            throw $error;
        } catch (Throwable $error) {
            Log::warning('Discord OAuth code exchange failed.', ['message' => $error->getMessage()]);

            return response()->json(['message' => 'Discord login could not be completed. Please try again.'], 401);
        }
    }

    public function callbackFailure(Request $request): JsonResponse
    {
        $data = $request->validate([
            'error' => ['required', 'string', 'max:100'],
            'error_description' => ['nullable', 'string', 'max:500'],
            'has_code' => ['required', 'boolean'],
            'has_state' => ['required', 'boolean'],
            'path' => ['nullable', 'string', 'max:200'],
            'query_keys' => ['nullable', 'array', 'max:20'],
            'query_keys.*' => ['string', 'max:40'],
            'fragment_keys' => ['nullable', 'array', 'max:20'],
            'fragment_keys.*' => ['string', 'max:40'],
        ]);

        Log::warning('Discord returned an incomplete or failed OAuth callback.', [
            'error' => $data['error'],
            'error_description' => $data['error_description'] ?? null,
            'has_code' => $data['has_code'],
            'has_state' => $data['has_state'],
            'path' => $data['path'] ?? null,
            'query_keys' => $data['query_keys'] ?? [],
            'fragment_keys' => $data['fragment_keys'] ?? [],
        ]);

        return response()->json(['ok' => true]);
    }

    public function me(Request $request, DashboardSuperadmin $dashboardSuperadmin): JsonResponse
    {
        $session = $request->attributes->get('dashboard.session');
        $identity = $session['identity'];
        $identity['is_superadmin'] = $dashboardSuperadmin->isUser((string) $identity['id']);

        return response()->json(['user' => $identity]);
    }

    public function logout(Request $request, DashboardJwt $jwt): JsonResponse
    {
        $jwt->revoke((string) $request->attributes->get('dashboard.token'));

        return response()->json(['ok' => true]);
    }

    private function exchange(Request $request, string $code, string $state, DashboardJwt $jwt, DiscordApi $discordApi, DashboardGuilds $dashboardGuilds, DashboardSuperadmin $dashboardSuperadmin): array
    {
        $cookieState = (string) $request->cookie('dashboard_oauth_state', '');
        if ($cookieState === '' || ! hash_equals($cookieState, $state)) {
            throw new \UnexpectedValueException('Discord OAuth state was not bound to this browser.');
        }
        $oauthState = $state === '' ? null : Cache::pull('dashboard:oauth-state:'.$state);
        if (! $oauthState) {
            throw new \UnexpectedValueException('Discord OAuth state was invalid or expired.');
        }
        $remember = is_array($oauthState) && ($oauthState['remember'] ?? false) === true;
        $tokenResponse = $discordApi->exchangeAuthorizationCode($code);
        $user = $discordApi->currentUser($tokenResponse['access_token']);
        if (! is_array($user) || ! isset($user['id'])) {
            throw new \UnexpectedValueException('Discord returned an incomplete user profile.');
        }

        $identity = [
            'id' => (string) $user['id'],
            'username' => (string) ($user['global_name'] ?? $user['username'] ?? 'Discord user'),
            'avatar' => isset($user['avatar']) ? (string) $user['avatar'] : null,
            'is_superadmin' => $dashboardSuperadmin->isUser((string) $user['id']),
        ];
        $guilds = $dashboardGuilds->configuredForUser($identity['id'], $tokenResponse['access_token']);

        User::updateDiscordProfile(
            $identity['id'],
            $identity['username'],
            (string) ($user['username'] ?? $identity['username']),
            isset($user['global_name']) ? (string) $user['global_name'] : null,
            $identity['avatar']
        );

        return [$identity, $jwt->issue($identity, $tokenResponse, $guilds, $remember)];
    }

    private function frontendUrl(): string
    {
        return rtrim((string) config('services.discord.frontend'), '/');
    }

    private function httpsUrl(mixed $value): ?string
    {
        $url = trim((string) $value);
        $scheme = parse_url($url, PHP_URL_SCHEME);

        if ($url === '' || filter_var($url, FILTER_VALIDATE_URL) === false || strtolower((string) $scheme) !== 'https') {
            return null;
        }

        return $url;
    }
}
