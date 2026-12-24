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

class AutoModerationController extends Controller
{
    use AuthorizesGuild;

    private const MAX_DELETE_PERIOD = 10080;

    private const MAX_MUTE_DAYS = 28;

    private const DEFAULT_AUTOBAN_DELETE_PERIOD_MINUTES = 60;

    private const DEFAULT_AUTOBAN_MUTE_DAYS = 7;

    public function show(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        try {
            $values = ServerConfig::valuesForServer($serverId, [
                'autoban_del_period', 'autoban_punishment', 'autoban_mute_days',
            ]);

            return response()->json([
                'autoban_del_period' => (int) ($values->get('autoban_del_period')?->long_value ?? $values->get('autoban_del_period')?->value ?? self::DEFAULT_AUTOBAN_DELETE_PERIOD_MINUTES),
                'autoban_punishment' => $values->get('autoban_punishment')?->long_value ?? $values->get('autoban_punishment')?->value ?? 'ban',
                'autoban_mute_days' => (int) ($values->get('autoban_mute_days')?->long_value ?? $values->get('autoban_mute_days')?->value ?? self::DEFAULT_AUTOBAN_MUTE_DAYS),
            ]);
        } catch (Throwable $error) {
            Log::error('Could not load autoban settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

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
                'autoban_del_period' => ['sometimes', 'integer', 'between:0,'.self::MAX_DELETE_PERIOD],
                'autoban_punishment' => ['sometimes', 'in:ban,mute'],
                'autoban_mute_days' => ['sometimes', 'integer', 'between:1,'.self::MAX_MUTE_DAYS],
            ]);
            if ($data === []) {
                throw ValidationException::withMessages(['config' => 'Submit at least one server setting to save.']);
            }

            $configValues = [];
            if (array_key_exists('autoban_del_period', $data)) {
                $configValues['autoban_del_period'] = ['integer', (string) $data['autoban_del_period']];
            }
            if (array_key_exists('autoban_punishment', $data)) {
                $configValues['autoban_punishment'] = ['string', (string) $data['autoban_punishment']];
            }
            if (array_key_exists('autoban_mute_days', $data)) {
                $configValues['autoban_mute_days'] = ['integer', (string) $data['autoban_mute_days']];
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
            Log::error('Could not save autoban settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not save server configuration.'], 500);
        }
    }

    private function invalidateCache(string $serverId): void
    {
        \Illuminate\Support\Facades\Redis::connection('bot_cache')->del('dbike-bot-srv-cfg:'.$serverId);
    }
}