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

class WelcomeMessageController extends Controller
{
    use AuthorizesGuild;

    private const MAX_WELCOME_MESSAGE = 2000;

    public function show(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        try {
            $values = ServerConfig::valuesForServer($serverId, [
                'welcome_message_active', 'welcome_channel_id', 'welcome_message',
            ]);

            return response()->json([
                'welcome_message_active' => filter_var($values->get('welcome_message_active')?->long_value ?? $values->get('welcome_message_active')?->value ?? false, FILTER_VALIDATE_BOOLEAN),
                'welcome_channel_id' => $values->get('welcome_channel_id')?->long_value ?? $values->get('welcome_channel_id')?->value,
                'welcome_message' => $values->get('welcome_message')?->long_value ?? $values->get('welcome_message')?->value ?? '',
            ]);
        } catch (Throwable $error) {
            Log::error('Could not load welcome message settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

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
                'welcome_message_active' => ['sometimes', 'boolean'],
                'welcome_channel_id' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9]{17,20}$/'],
                'welcome_message' => ['sometimes', 'nullable', 'string', 'max:'.self::MAX_WELCOME_MESSAGE],
            ]);
            if ($data === []) {
                throw ValidationException::withMessages(['config' => 'Submit at least one server setting to save.']);
            }

            $welcomeFields = ['welcome_message_active', 'welcome_channel_id', 'welcome_message'];
            $welcomeWasChanged = collect($welcomeFields)->contains(static fn (string $field): bool => array_key_exists($field, $data));
            $welcomeActive = array_key_exists('welcome_message_active', $data)
                ? (bool) $data['welcome_message_active']
                : filter_var($this->configValue($serverId, 'welcome_message_active') ?? false, FILTER_VALIDATE_BOOLEAN);
            $welcomeChannelId = array_key_exists('welcome_channel_id', $data)
                ? $data['welcome_channel_id']
                : $this->configValue($serverId, 'welcome_channel_id');
            $welcomeMessage = (string) (array_key_exists('welcome_message', $data)
                ? ($data['welcome_message'] ?? '')
                : ($this->configValue($serverId, 'welcome_message') ?? ''));

            if ($welcomeWasChanged && $welcomeActive && (empty($welcomeChannelId) || trim($welcomeMessage) === '')) {
                throw ValidationException::withMessages(['welcome_message' => 'Enabled welcome messages need a channel and message.']);
            }
            if ($welcomeWasChanged && strlen(mb_convert_encoding(str_replace('[@user]', '<@18446744073709551615>', $welcomeMessage), 'UTF-16LE')) / 2 > self::MAX_WELCOME_MESSAGE) {
                throw ValidationException::withMessages(['welcome_message' => 'The rendered welcome message is too long.']);
            }

            $configValues = [];
            if (array_key_exists('welcome_message_active', $data)) {
                $configValues['welcome_message_active'] = ['boolean', $data['welcome_message_active'] ? 'true' : 'false'];
            }
            if (array_key_exists('welcome_channel_id', $data)) {
                $configValues['welcome_channel_id'] = ['string', $data['welcome_channel_id'] ?: null];
            }
            if (array_key_exists('welcome_message', $data)) {
                $configValues['welcome_message'] = ['text', ! empty($data['welcome_message']) ? (string) $data['welcome_message'] : null];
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
            Log::error('Could not save welcome message settings.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not save server configuration.'], 500);
        }
    }

    private function configValue(string $serverId, string $code): ?string
    {
        $values = ServerConfig::valuesForServer($serverId, [$code]);
        $value = $values->get($code);

        return $value?->long_value ?? $value?->value;
    }
}