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

use App\Models\ServerConfig;
use App\Services\TwitchEventSub;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Redis;
use JsonException;
use RuntimeException;

class TwitchWebhookController extends Controller
{
    private const MAX_TIMESTAMP_AGE_SECONDS = 600;

    public function handle(Request $request, TwitchEventSub $twitchEventSub): Response|JsonResponse
    {
        $rawBody = $request->getContent();
        $messageId = (string) $request->header('Twitch-Eventsub-Message-Id', '');
        $messageType = (string) $request->header('Twitch-Eventsub-Message-Type', '');
        Log::info('Twitch EventSub webhook request received.', [
            'message_id' => $messageId ?: null,
            'message_type' => $messageType ?: null,
            'content_length' => strlen($rawBody),
            'remote_address' => $request->ip(),
        ]);
        $timestamp = (string) $request->header('Twitch-Eventsub-Message-Timestamp', '');
        $signature = (string) $request->header('Twitch-Eventsub-Message-Signature', '');
        $secret = (string) config('services.twitch.eventsub_secret', '');
        if (strlen($secret) < 10 || strlen($secret) > 100 || $messageId === '' || $timestamp === '' || ! preg_match('/^sha256=[a-f0-9]{64}$/i', $signature)) {
            Log::warning('Rejected malformed Twitch EventSub request.', ['message_id' => $messageId ?: null]);

            return response()->json(['message' => 'Invalid EventSub request.'], 403);
        }

        $expected = 'sha256='.hash_hmac('sha256', $messageId.$timestamp.$rawBody, $secret);
        if (! hash_equals($expected, $signature)) {
            Log::warning('Rejected Twitch EventSub request with invalid signature.', ['message_id' => $messageId]);

            return response()->json(['message' => 'Invalid EventSub signature.'], 403);
        }

        if (! $this->timestampIsFresh($timestamp)) {
            Log::warning('Rejected stale or malformed Twitch EventSub timestamp.', ['message_id' => $messageId]);

            return response()->json(['message' => 'Invalid EventSub timestamp.'], 403);
        }

        try {
            $payload = json_decode($rawBody, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            Log::warning('Rejected invalid JSON from Twitch EventSub.', ['message_id' => $messageId]);

            return response()->json(['message' => 'Invalid JSON.'], 400);
        }

        if ($messageType === 'webhook_callback_verification' && is_string($payload['challenge'] ?? null)) {
            $challenge = $payload['challenge'];
            Log::info('Responding to Twitch EventSub callback verification.', ['message_id' => $messageId]);

            return response($challenge, 200, [
                'Content-Type' => 'text/plain; charset=utf-8',
                'Content-Length' => (string) strlen($challenge),
            ]);
        }

        if ($messageType === 'revocation') {
            Log::warning('Twitch EventSub subscription revoked.', [
                'message_id' => $messageId,
                'subscription_type' => $payload['subscription']['type'] ?? null,
                'status' => $payload['subscription']['status'] ?? null,
            ]);

            return response()->noContent();
        }

        if ($messageType !== 'notification' || ($payload['subscription']['type'] ?? null) !== 'stream.online'
            || ! is_array($payload['event'] ?? null) || ! is_string($payload['event']['broadcaster_user_id'] ?? null)) {
            Log::info('Ignored unsupported Twitch EventSub message.', ['message_id' => $messageId, 'message_type' => $messageType]);

            return response()->noContent();
        }

        $event = $payload['event'];
        $streamDetails = null;
        try {
            $streamDetails = $twitchEventSub->liveStreamDetails($event['broadcaster_user_id']);
        } catch (\Throwable $error) {
            Log::warning('Could not fetch Twitch stream details for the live announcement.', [
                'message_id' => $messageId,
                'broadcaster_user_id' => $event['broadcaster_user_id'],
                'message' => $error->getMessage(),
            ]);
        }
        $eventData = [
            'message_id' => $messageId,
            'broadcaster_user_id' => $event['broadcaster_user_id'],
            'broadcaster_user_name' => (string) ($event['broadcaster_user_name'] ?? $event['broadcaster_user_login'] ?? 'Twitch broadcaster'),
            'broadcaster_user_login' => (string) ($event['broadcaster_user_login'] ?? ''),
            'title' => (string) ($streamDetails['title'] ?? $event['title'] ?? ''),
            'category_name' => (string) ($streamDetails['game_name'] ?? $event['category_name'] ?? ''),
            'thumbnail_url' => (string) ($streamDetails['thumbnail_url'] ?? ''),
            'stream_id' => (string) ($streamDetails['stream_id'] ?? $event['id'] ?? ''),
            'started_at' => (string) ($event['started_at'] ?? ''),
        ];

        try {
            $redis = Redis::connection('bot_cache');
            $dedupeKey = 'discord-bot:twitch-eventsub:'.$messageId;
            if (! $redis->setnx($dedupeKey, '1')) {
                Log::info('Ignored duplicate Twitch EventSub delivery.', ['message_id' => $messageId]);

                return response()->noContent();
            }
            $redis->expire($dedupeKey, self::MAX_TIMESTAMP_AGE_SECONDS);
            $targets = [];
            $configs = ServerConfig::query()->where('config_code', 'twitch_broadcasters')->get();
            foreach ($configs as $config) {
                $ids = json_decode((string) ($config->long_value ?? $config->value ?? '[]'), true);
                if (! is_array($ids) || ! in_array($event['broadcaster_user_id'], $ids, true)) {
                    continue;
                }
                $channelConfig = ServerConfig::query()->where('server_id', $config->server_id)->where('config_code', 'twitch_channel_id')->first();
                $channelId = (string) ($channelConfig?->value ?? $channelConfig?->long_value ?? '');
                if (! preg_match('/^[0-9]{17,20}$/', $channelId)) {
                    continue;
                }
                $messageConfig = ServerConfig::query()->where('server_id', $config->server_id)->where('config_code', 'twitch_notification_message')->first();
                $roleConfig = ServerConfig::query()->where('server_id', $config->server_id)->where('config_code', 'twitch_mention_role_id')->first();
                $targets['server:'.$config->server_id] = [
                    'channel_id' => $channelId,
                    'notification_message' => (string) ($messageConfig?->long_value ?? $messageConfig?->value ?? ''),
                    'mention_role_id' => (string) ($roleConfig?->value ?? $roleConfig?->long_value ?? ''),
                ];
            }
            $subscriberCount = 0;
            foreach (array_values($targets) as $target) {
                $subscriberCount += (int) $redis->publish(
                    'discord-bot:twitch-stream-online',
                    json_encode($eventData + $target, JSON_THROW_ON_ERROR),
                );
            }
            Log::info('Twitch stream.online event routing completed.', [
                'message_id' => $messageId,
                'broadcaster_user_id' => $event['broadcaster_user_id'],
                'target_count' => count($targets),
                'redis_subscriber_count' => $subscriberCount,
            ]);
            if ($targets !== [] && $subscriberCount < 1) {
                throw new RuntimeException('No BotApp process is subscribed to discord-bot:twitch-stream-online.');
            }
            if ($targets === []) {
                Log::warning('Twitch stream.online event has no configured Discord destination.', [
                    'message_id' => $messageId,
                    'broadcaster_user_id' => $event['broadcaster_user_id'],
                ]);
            }

            return response()->noContent();
        } catch (\Throwable $error) {
            if (isset($redis, $dedupeKey)) {
                $redis->del($dedupeKey);
            }
            Log::error('Could not forward Twitch EventSub event to BotApp.', [
                'message_id' => $messageId,
                'broadcaster_user_id' => $event['broadcaster_user_id'],
                'message' => $error->getMessage(),
            ]);

            return response()->json(['message' => 'Event delivery is temporarily unavailable.'], 503);
        }
    }

    private function timestampIsFresh(string $timestamp): bool
    {
        if (! preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/', $timestamp)) {
            return false;
        }

        try {
            $deliveryTime = new \DateTimeImmutable($timestamp);
        } catch (\Throwable) {
            return false;
        }

        return abs(now()->getTimestamp() - $deliveryTime->getTimestamp()) <= self::MAX_TIMESTAMP_AGE_SECONDS;
    }
}
