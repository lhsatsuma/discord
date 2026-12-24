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

namespace App\Http\Controllers\Concerns;

use App\Lib\DiscordApi;
use App\Lib\DiscordRateLimitException;
use App\Lib\DiscordUnauthorizedException;
use App\Services\DashboardGuilds;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Throwable;

trait AuthorizesGuild
{
    /** @return array{0: array<int, array{id: string, name: string, icon: ?string}>, 1: ?JsonResponse} */
    protected function verifiedGuilds(Request $request, DashboardGuilds $dashboardGuilds): array
    {
        try {
            $session = $request->attributes->get('dashboard.session');
            $guilds = $dashboardGuilds->configuredForUser(
                (string) $session['identity']['id'],
                (string) $session['access_token']
            );

            return [$guilds, null];
        } catch (DiscordRateLimitException $error) {
            Log::warning('Discord rate limited a server permission check.', ['retry_after' => $error->retryAfter]);

            return [[], response()->json([
                'message' => 'Discord is temporarily rate limiting requests. Please try again shortly.',
                'retry_after' => $error->retryAfter,
            ], 429)->header('Retry-After', (string) $error->retryAfter)];
        } catch (DiscordUnauthorizedException $error) {
            return [[], response()->json(['message' => 'Discord session expired. Sign in again.'], 401)];
        } catch (Throwable $error) {
            Log::warning('Could not verify Discord server permissions.', ['message' => $error->getMessage()]);

            return [[], response()->json(['message' => 'Could not verify your Discord permissions.'], 502)];
        }
    }

    /** @return array{0: array{id: string, name: string, icon: ?string}|null, 1: ?JsonResponse} */
    protected function authorizedGuild(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): array
    {
        [$guilds, $error] = $this->verifiedGuilds($request, $dashboardGuilds);
        if ($error) {
            return [null, $error];
        }

        $guild = collect($guilds)->firstWhere('id', $serverId);
        if (! $guild) {
            return [null, response()->json(['message' => 'You no longer have permission to manage this server.'], 403)];
        }

        return [$guild, null];
    }

    protected function activeServer(string $serverId): ?\App\Models\Server
    {
        return \App\Models\Server::findActive($serverId);
    }

    protected function discordChannels(DiscordApi $discordApi, string $serverId): array
    {
        return $discordApi->botGuildChannels($serverId);
    }

    protected function userId(Request $request): string
    {
        return (string) $request->attributes->get('dashboard.session')['identity']['id'];
    }
}