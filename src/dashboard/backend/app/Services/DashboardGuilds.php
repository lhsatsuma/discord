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

namespace App\Services;

use App\Lib\DiscordApi;
use App\Models\Server;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class DashboardGuilds
{
    private const CACHE_TTL_SECONDS = 60;

    private const SUPERADMIN_ICON_CACHE_TTL_SECONDS = 180;

    public function __construct(
        private readonly DiscordApi $discordApi,
        private readonly DashboardSuperadmin $dashboardSuperadmin,
    ) {}

    /** @return list<array{id: string, name: string, icon: ?string}> */
    public function configuredForUser(string $userId, string $accessToken): array
    {
        if ($this->dashboardSuperadmin->isUser($userId)) {
            Log::debug('Discord system superadmin bypassed server permission checks.', [
                'discord_user_id' => $userId,
            ]);
            try {
                $guildIcons = $this->guildIconsForUser($userId, $accessToken);
            } catch (\Throwable $error) {
                Log::warning('Could not load Discord guild icons for system superadmin.', [
                    'discord_user_id' => $userId,
                    'message' => $error->getMessage(),
                ]);
                $guildIcons = [];
            }

            return Server::activeForDashboard()
                ->map(static fn ($server): array => [
                    'id' => (string) $server->id,
                    'name' => (string) ($server->name ?: $server->id),
                    'icon' => $guildIcons[(string) $server->id] ?? null,
                ])
                ->all();
        }

        $cache = Cache::store('redis');
        $key = 'dashboard:configured-guilds:v1:'.$userId;

        $guilds = $cache->get($key);
        if (is_array($guilds)) {
            Log::debug('Discord manageable guild cache hit.', [
                'discord_user_id' => $userId,
                'cache_ttl_seconds' => self::CACHE_TTL_SECONDS,
            ]);
            $configuredGuilds = $this->filterConfiguredGuilds($guilds);
            if ($configuredGuilds !== $guilds) {
                $cache->put($key, $configuredGuilds, now()->addSeconds(self::CACHE_TTL_SECONDS));
            }

            return $configuredGuilds;
        }

        Log::debug('Discord manageable guild cache miss.', [
            'discord_user_id' => $userId,
            'cache_ttl_seconds' => self::CACHE_TTL_SECONDS,
        ]);

        return $cache->lock($key.':lock', 15)->block(12, function () use ($cache, $key, $userId, $accessToken): array {
            $guilds = $cache->get($key);
            if (is_array($guilds)) {
                Log::debug('Discord manageable guild cache hit after lock.', [
                    'discord_user_id' => $userId,
                    'cache_ttl_seconds' => self::CACHE_TTL_SECONDS,
                ]);
                $configuredGuilds = $this->filterConfiguredGuilds($guilds);
                if ($configuredGuilds !== $guilds) {
                    $cache->put($key, $configuredGuilds, now()->addSeconds(self::CACHE_TTL_SECONDS));
                }

                return $configuredGuilds;
            }

            $manageableGuilds = array_values(array_map(static fn (array $guild): array => [
                'id' => (string) $guild['id'],
                'name' => (string) $guild['name'],
                'icon' => isset($guild['icon']) ? (string) $guild['icon'] : null,
            ], array_filter($this->discordApi->currentUserGuilds($accessToken, $userId), static function ($guild): bool {
                if (! is_array($guild) || ! isset($guild['id'], $guild['name'], $guild['permissions'])) {
                    return false;
                }
                $permissions = (int) $guild['permissions'];

                return ($permissions & 8) !== 0 || ($permissions & 32) !== 0;
            })));
            $configuredGuilds = $this->filterConfiguredGuilds($manageableGuilds);
            $cache->put($key, $configuredGuilds, now()->addSeconds(self::CACHE_TTL_SECONDS));

            return $configuredGuilds;
        });
    }

    /** @param list<array{id: string, name: string, icon: ?string}> $guilds
     * @return list<array{id: string, name: string, icon: ?string}>
     */
    private function filterConfiguredGuilds(array $guilds): array
    {
        $ids = array_values(array_map(static fn (array $guild): string => (string) $guild['id'], $guilds));
        if ($ids === []) {
            return [];
        }

        $configuredIds = Server::activeIdsAmong($ids)->flip();

        return array_values(array_filter(
            $guilds,
            static fn (array $guild): bool => $configuredIds->has((string) $guild['id'])
        ));
    }

    /** @return array<string, ?string> */
    private function guildIconsForUser(string $userId, string $accessToken): array
    {
        $cache = Cache::store('redis');
        $key = 'dashboard:superadmin-guild-icons:v1:'.$userId;
        $icons = $cache->get($key);
        if (is_array($icons)) {
            return $icons;
        }

        return $cache->lock($key.':lock', 15)->block(12, function () use ($cache, $key, $userId, $accessToken): array {
            $icons = $cache->get($key);
            if (is_array($icons)) {
                return $icons;
            }

            $icons = [];
            try {
                foreach ($this->discordApi->currentUserGuilds($accessToken, $userId) as $guild) {
                    if (! is_array($guild) || ! isset($guild['id'])) {
                        continue;
                    }
                    $icons[(string) $guild['id']] = isset($guild['icon']) ? (string) $guild['icon'] : null;
                }
            } catch (\Throwable $error) {
                Log::warning('Could not load Discord guild icons for system superadmin.', [
                    'discord_user_id' => $userId,
                    'message' => $error->getMessage(),
                ]);
            }

            $cache->put($key, $icons, now()->addSeconds(self::SUPERADMIN_ICON_CACHE_TTL_SECONDS));

            return $icons;
        });
    }
}
