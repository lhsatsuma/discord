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

use App\Http\Controllers\Concerns\AuthorizesGuild;
use App\Lib\DiscordApi;
use App\Models\Server;
use App\Models\TriviaCategory;
use App\Services\DashboardGuilds;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Throwable;

class AdminConfigController extends Controller
{
    use AuthorizesGuild;

    /** @var array<string, class-string<Controller>> */
    private const SECTIONS = [
        'locale' => LocaleSettingsController::class,
        'memes' => MemeSettingsController::class,
        'autoban' => AutoModerationController::class,
        'channels' => ChannelRulesController::class,
        'voice' => VoiceUpdatesController::class,
        'welcome' => WelcomeMessageController::class,
        'trivia' => TriviaSettingsController::class,
        'twitch' => TwitchSettingsController::class,
        'court' => CommunityCourtSettingsController::class,
    ];

    public function servers(Request $request, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guilds, $error] = $this->verifiedGuilds($request, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        return response()->json(['servers' => $guilds]);
    }

    public function show(Request $request, string $serverId, DiscordApi $discordApi, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        try {
            $server = Server::findActive($serverId);
            if (! $server) {
                return response()->json(['message' => 'This server is not configured for the bot.'], 404);
            }

            $channels = array_values(array_map(static fn (array $channel): array => [
                'id' => (string) $channel['id'], 'name' => (string) $channel['name'],
            ], array_filter($discordApi->botGuildChannels($serverId), static fn ($channel): bool => is_array($channel) && ($channel['type'] ?? null) === 0)));

            $roleOptionsError = null;
            try {
                $roles = $discordApi->botGuildRoles($serverId);
            } catch (Throwable $error) {
                Log::warning('Could not load server roles for Twitch alert settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);
                $roles = [];
                $roleOptionsError = 'Could not load roles. Make sure the bot has the Manage Roles permission.';
            }
            $roles = array_values(array_map(static fn (array $role): array => [
                'id' => (string) $role['id'], 'name' => (string) $role['name'],
            ], array_filter($roles, static fn ($role): bool => is_array($role)
                && isset($role['id'], $role['name'])
                && (string) $role['id'] !== $serverId
                && ! ($role['managed'] ?? false))));

            $config = [];
            foreach (self::SECTIONS as $section) {
                $controller = new $section();
                $response = $controller->show($request, $serverId, $dashboardGuilds);
                if ($response->getStatusCode() !== 200) {
                    throw new \RuntimeException('Could not load '.$section.': '.$response->getContent());
                }
                $config += json_decode((string) $response->getContent(), true, 512, JSON_THROW_ON_ERROR);
            }

            return response()->json([
                'server' => $guild,
                'config' => $config,
                'trivia_categories' => TriviaCategory::catalog()->map(static fn (TriviaCategory $category): array => [
                    'id' => (string) $category->id,
                    'short_description' => (string) $category->short_description,
                    'description' => (string) $category->description,
                    'locale' => (string) $category->locale,
                    'approved' => (bool) $category->approved,
                ])->all(),
                'channels' => $channels,
                'roles' => $roles,
                'role_options_error' => $roleOptionsError,
            ]);
        } catch (Throwable $error) {
            Log::error('Could not load server configuration.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not load server configuration.'], 500);
        }
    }

    public function update(Request $request, string $serverId, DiscordApi $discordApi, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        $page = (string) $request->query('group', 'locale');

        return $this->updateGroup($request, $serverId, $page, $discordApi, $dashboardGuilds);
    }

    public function showGroup(Request $request, string $serverId, string $group, DiscordApi $discordApi, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        $controller = $this->sectionController($group);
        if (! $controller) {
            return response()->json(['message' => 'Unknown settings group.'], 422);
        }

        return $controller->show($request, $serverId, $dashboardGuilds);
    }

    public function updateGroup(Request $request, string $serverId, string $group, DiscordApi $discordApi, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        $controller = $this->sectionController($group);
        if (! $controller) {
            return response()->json(['message' => 'Unknown settings group.'], 422);
        }

        return $controller->update($request, $serverId, $dashboardGuilds);
    }

    private function sectionController(string $group): ?Controller
    {
        $class = self::SECTIONS[$group] ?? null;
        if (! $class) {
            return null;
        }

        return new $class();
    }

    public function resetTriviaAnswers(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        return (new TriviaAnswerResetController())($request, $serverId, $dashboardGuilds);
    }
}