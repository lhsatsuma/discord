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

class TriviaSettingsController extends Controller
{
    use AuthorizesGuild;

    public function show(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        try {
            $locale = $this->configValue($serverId, 'locale') ?? 'en-US';
            $availableTriviaCategoryIds = \App\Models\TriviaCategory::idsForLocale($locale);
            $categoryIds = json_decode($this->configValue($serverId, 'trivia_categories') ?? 'null', true);
            if (! is_array($categoryIds)) {
                $categoryIds = $availableTriviaCategoryIds;
            } else {
                $categoryIds = array_values(array_intersect(
                    array_filter($categoryIds, 'is_string'),
                    $availableTriviaCategoryIds,
                ));
                if ($categoryIds === []) {
                    $categoryIds = $availableTriviaCategoryIds;
                }
            }

            return response()->json([
                'trivia_categories' => array_values(array_filter($categoryIds, 'is_string')),
            ]);
        } catch (Throwable $error) {
            Log::error('Could not load trivia settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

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
                'trivia_categories' => ['sometimes', 'array', 'min:1', 'max:100'],
                'trivia_categories.*' => ['required', 'string', 'uuid', 'distinct'],
            ]);
            if ($data === []) {
                throw ValidationException::withMessages(['config' => 'Submit at least one server setting to save.']);
            }

            $locale = $this->configValue($serverId, 'locale') ?? 'en-US';
            if (array_key_exists('trivia_categories', $data)) {
                $availableTriviaCategoryIds = \App\Models\TriviaCategory::idsForLocale($locale);
                if (array_diff($data['trivia_categories'], $availableTriviaCategoryIds) !== []) {
                    throw ValidationException::withMessages([
                        'trivia_categories' => 'Choose trivia categories available for the selected server language.',
                    ]);
                }
            }

            $configValues = [
                'trivia_categories' => ['text', json_encode(array_values($data['trivia_categories']), JSON_THROW_ON_ERROR)],
            ];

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
            Log::error('Could not save trivia settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not save server configuration.'], 500);
        }
    }

    private function configValue(string $serverId, string $code): ?string
    {
        $values = ServerConfig::valuesForServer($serverId, [$code]);
        $value = $values->get($code);

        return $value?->long_value ?? $value?->value;
    }

    private function invalidateCache(string $serverId): void
    {
        \Illuminate\Support\Facades\Redis::connection('bot_cache')->del('dbike-bot-srv-cfg:'.$serverId);
    }
}