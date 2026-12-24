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
use Illuminate\Support\Facades\Redis;
use Illuminate\Validation\ValidationException;
use Throwable;

class TwitchSettingsController extends Controller
{
    use AuthorizesGuild;

    public function show(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        try {
            $values = ServerConfig::valuesForServer($serverId, [
                'twitch_broadcasters', 'twitch_channel_id',
                'twitch_broadcaster_channels', 'twitch_notification_message', 'twitch_mention_role_id',
            ]);
            $channelIds = json_decode($values->get('twitch_broadcasters')?->long_value ?? $values->get('twitch_broadcasters')?->value ?? '[]', true);
            $channelIds = is_array($channelIds) ? array_values(array_filter($channelIds, 'is_string')) : [];

            return response()->json([
                'twitch_broadcasters' => $channelIds,
                'twitch_channel_id' => $values->get('twitch_channel_id')?->long_value ?? $values->get('twitch_channel_id')?->value,
                'twitch_notification_message' => $values->get('twitch_notification_message')?->long_value ?? $values->get('twitch_notification_message')?->value ?? '',
                'twitch_mention_role_id' => $values->get('twitch_mention_role_id')?->long_value ?? $values->get('twitch_mention_role_id')?->value,
            ]);
        } catch (Throwable $error) {
            Log::error('Could not load Twitch alert settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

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
                'twitch_broadcasters' => ['sometimes', 'array', 'max:100'],
                'twitch_broadcasters.*' => ['required', 'string', 'regex:~^(?:https?://)?(?:www\\.)?twitch\\.tv/[A-Za-z0-9_]{1,25}/?$~i', 'distinct'],
                'twitch_channel_id' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9]{17,20}$/'],
                'twitch_notification_message' => ['sometimes', 'nullable', 'string', 'max:1800'],
                'twitch_mention_role_id' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9]{17,20}$/'],
            ]);
            if ($data === []) {
                throw ValidationException::withMessages(['config' => 'Submit at least one server setting to save.']);
            }

            $configValues = [];
            if (array_key_exists('twitch_broadcasters', $data)) {
                $configValues['twitch_broadcasters'] = ['text', json_encode(array_values($data['twitch_broadcasters']), JSON_THROW_ON_ERROR)];
            }
            if (array_key_exists('twitch_channel_id', $data)) {
                $configValues['twitch_channel_id'] = ['string', $data['twitch_channel_id'] ?: null];
            }
            if (array_key_exists('twitch_notification_message', $data)) {
                $configValues['twitch_notification_message'] = ['text', (string) ($data['twitch_notification_message'] ?? '')];
            }
            if (array_key_exists('twitch_mention_role_id', $data)) {
                $configValues['twitch_mention_role_id'] = ['string', $data['twitch_mention_role_id'] ?: null];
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

            return response()->json(['ok' => true]);
        } catch (ValidationException $error) {
            throw $error;
        } catch (Throwable $error) {
            Log::error('Could not save Twitch alert settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not save server configuration.'], 500);
        }
    }
}