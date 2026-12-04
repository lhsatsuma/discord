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

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection as SupportCollection;

#[Fillable(['id', 'created_at', 'updated_at', 'created_by', 'active', 'name'])]
class Server extends Model
{
    protected $table = 'servers';

    protected $keyType = 'string';

    public $incrementing = false;

    public static function findActive(string $serverId): ?self
    {
        return static::query()->whereKey($serverId)->where('active', true)->first();
    }

    /** @return EloquentCollection<int, self> */
    public static function activeForDashboard(): EloquentCollection
    {
        return static::query()->where('active', true)->orderBy('name')->get(['id', 'name']);
    }

    /** @param list<string> $serverIds
     * @return SupportCollection<int, string>
     */
    public static function activeIdsAmong(array $serverIds): SupportCollection
    {
        if ($serverIds === []) {
            return collect();
        }

        return static::query()
            ->where('active', true)
            ->whereIn('id', $serverIds)
            ->pluck('id')
            ->map(static fn ($id): string => (string) $id);
    }

    public static function updateActiveBy(string $serverId, string $userId): int
    {
        return static::query()->whereKey($serverId)->where('active', true)->update([
            'updated_at' => now(),
            'created_by' => $userId,
        ]);
    }

    protected function casts(): array
    {
        return [
            'active' => 'boolean',
        ];
    }

    public function configs(): HasMany
    {
        return $this->hasMany(ServerConfig::class, 'server_id', 'id');
    }

    public function adminChannels(): HasMany
    {
        return $this->hasMany(AdminChannel::class, 'server', 'id');
    }

    public function forbiddenChannels(): HasMany
    {
        return $this->hasMany(ForbiddenChannel::class, 'server', 'id');
    }
}
