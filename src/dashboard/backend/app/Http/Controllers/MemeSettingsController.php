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
use App\Models\Server;
use App\Models\ServerConfig;
use App\Services\DashboardGuilds;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

class MemeSettingsController extends Controller
{
    use AuthorizesGuild;

    public function show(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        try {
            $values = ServerConfig::valuesForServer($serverId, ['reddit_odd_memes', 'subreddits_memes']);

            return response()->json([
                'reddit_odd_memes' => (int) ($values->get('reddit_odd_memes')?->long_value ?? $values->get('reddit_odd_memes')?->value ?? 5),
                'subreddits_memes' => preg_split('/[,\r\n]/', $values->get('subreddits_memes')?->long_value ?? $values->get('subreddits_memes')?->value ?? '', -1, PREG_SPLIT_NO_EMPTY) ?: [],
            ]);
        } catch (Throwable $error) {
            Log::error('Could not load meme settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not load server configuration.'], 500);
        }
    }

    public function update(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        try {
            $data = $request->validate([
                'reddit_odd_memes' => ['sometimes', 'integer', 'between:0,10'],
                'subreddits_memes' => ['sometimes', 'array', 'max:100'],
                'subreddits_memes.*' => ['string', 'regex:/^[A-Za-z0-9_]{1,21}$/'],
            ]);
            if ($data === []) {
                throw ValidationException::withMessages(['config' => 'Submit at least one server setting to save.']);
            }

            $configValues = [];
            if (array_key_exists('reddit_odd_memes', $data)) {
                $configValues['reddit_odd_memes'] = ['integer', (string) $data['reddit_odd_memes']];
            }
            if (array_key_exists('subreddits_memes', $data)) {
                $subreddits = array_values(array_unique(array_map('trim', $data['subreddits_memes'])));
                $configValues['subreddits_memes'] = ['text', implode(',', $subreddits)];
            }

            $userId = $this->userId($request);
            $updated = DB::transaction(function () use ($serverId, $configValues, $userId): int {
                if (Server::updateActiveBy($serverId, $userId) <= 0) {
                    return 0;
                }
                ServerConfig::upsertForServer($serverId, $configValues, $userId);

                return 1;
            });
            if (! $updated) {
                return response()->json(['message' => 'Could not save configuration for this server.'], 404);
            }

            $this->invalidateCache($serverId);

            return response()->json(['ok' => true]);
        } catch (ValidationException $error) {
            throw $error;
        } catch (Throwable $error) {
            Log::error('Could not save meme settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not save server configuration.'], 500);
        }
    }

    private function invalidateCache(string $serverId): void
    {
        \Illuminate\Support\Facades\Redis::connection('bot_cache')->del('dbike-bot-srv-cfg:'.$serverId);
    }
}