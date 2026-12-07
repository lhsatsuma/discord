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

namespace App\Models\Concerns;

use Illuminate\Support\Str;

trait SynchronizesServerChannels
{
    /** @return list<string> */
    public static function channelIdsForServer(string $serverId): array
    {
        return static::query()
            ->where('server', $serverId)
            ->orderBy('channel_id')
            ->pluck('channel_id')
            ->map(static fn ($id): string => (string) $id)
            ->all();
    }

    /** @param list<string> $channelIds */
    public static function syncForServer(string $serverId, array $channelIds, string $userId): void
    {
        $channelIds = array_values(array_unique($channelIds));
        $existingIds = static::query()
            ->where('server', $serverId)
            ->lockForUpdate()
            ->pluck('channel_id')
            ->map(static fn ($id): string => (string) $id)
            ->all();
        $existing = array_fill_keys($existingIds, true);

        $removedIds = array_values(array_diff($existingIds, $channelIds));
        if ($removedIds !== []) {
            static::query()
                ->where('server', $serverId)
                ->whereIn('channel_id', $removedIds)
                ->delete();
        }

        $addedIds = array_values(array_filter(
            $channelIds,
            static fn (string $id): bool => ! isset($existing[$id])
        ));
        if ($addedIds === []) {
            return;
        }

        $now = now();
        static::query()->insert(array_map(static fn (string $channelId): array => [
            'id' => (string) Str::uuid(),
            'created_at' => $now,
            'updated_at' => $now,
            'created_by' => $userId,
            'server' => $serverId,
            'channel_id' => $channelId,
        ], $addedIds));
    }
}
