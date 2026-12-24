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
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KILL, EXPRESS OR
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

class ChannelRulesController extends Controller
{
    use AuthorizesGuild;

    public function show(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        try {
            return response()->json([
                'admin_channels' => \App\Models\AdminChannel::channelIdsForServer($serverId),
                'forbidden_channels' => \App\Models\ForbiddenChannel::channelIdsForServer($serverId),
                'birthday_channels' => \App\Models\BirthdayChannel::channelIdsForServer($serverId),
            ]);
        } catch (Throwable $error) {
            Log::error('Could not load channel rules.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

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
                'admin_channels' => ['sometimes', 'array', 'max:500'],
                'admin_channels.*' => ['required', 'string', 'regex:/^[0-9]{17,20}$/', 'distinct'],
                'forbidden_channels' => ['sometimes', 'array', 'max:500'],
                'forbidden_channels.*' => ['required', 'string', 'regex:/^[0-9]{17,20}$/', 'distinct'],
                'birthday_channels' => ['sometimes', 'array', 'max:500'],
                'birthday_channels.*' => ['required', 'string', 'regex:/^[0-9]{17,20}$/', 'distinct'],
            ]);
            if ($data === []) {
                throw ValidationException::withMessages(['config' => 'Submit at least one server setting to save.']);
            }

            $fields = ['admin_channels', 'forbidden_channels', 'birthday_channels'];
            if (! collect($fields)->contains(static fn (string $field): bool => array_key_exists($field, $data))) {
                throw ValidationException::withMessages(['config' => 'Submit at least one server setting to save.']);
            }

            $fields = ['admin_channels', 'forbidden_channels', 'birthday_channels'];
            $userId = $this->userId($request);
            $updated = DB::transaction(function () use ($serverId, $data, $fields, $userId): int {
                if (Server::updateActiveBy($serverId, $userId) <= 0) {
                    return 0;
                }
                foreach ($fields as $field) {
                    if (! array_key_exists($field, $data)) {
                        continue;
                    }
                    match ($field) {
                        'admin_channels' => \App\Models\AdminChannel::syncForServer($serverId, $data[$field], $userId),
                        'forbidden_channels' => \App\Models\ForbiddenChannel::syncForServer($serverId, $data[$field], $userId),
                        'birthday_channels' => \App\Models\BirthdayChannel::syncForServer($serverId, $data[$field], $userId),
                        default => null,
                    };
                }

                return 1;
            });
            if (! $updated) {
                return response()->json(['message' => 'Could not save configuration for this server.'], 404);
            }

            return response()->json(['ok' => true]);
        } catch (ValidationException $error) {
            throw $error;
        } catch (Throwable $error) {
            Log::error('Could not save channel rules.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not save server configuration.'], 500);
        }
    }
}