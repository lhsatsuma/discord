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

use Illuminate\Support\Facades\Http;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class TwitchEventSub
{
    /** @param list<string> $channels @return array<string, string> normalized channel URL => Twitch user ID */
    public function resolveBroadcasterChannels(array $channels): array
    {
        $logins = [];
        foreach ($channels as $channel) {
            if (! preg_match('~^(?:https?://)?(?:www\.)?twitch\.tv/([A-Za-z0-9_]{1,25})/?$~i', trim($channel), $matches)) {
                throw new RuntimeException('Enter a Twitch channel URL such as https://www.twitch.tv/bigbangdbike.');
            }
            $login = strtolower($matches[1]);
            $logins[$login] = 'https://www.twitch.tv/'.$login;
        }
        if ($logins === []) return [];

        $headers = $this->appHeaders();
        $query = implode('&', array_map(static fn (string $login): string => 'login='.rawurlencode($login), array_keys($logins)));
        $response = $this->http()->withHeaders($headers)->get('https://api.twitch.tv/helix/users?'.$query)->throw()->json();
        $resolved = [];
        foreach (($response['data'] ?? []) as $user) {
            if (is_string($user['login'] ?? null) && is_string($user['id'] ?? null)) {
                $resolved[strtolower($user['login'])] = $user['id'];
            }
        }
        $result = [];
        foreach ($logins as $login => $url) {
            if (! isset($resolved[$login])) throw new RuntimeException('Twitch channel not found: '.$url);
            $result[$url] = $resolved[$login];
        }
        return $result;
    }

    /** @param list<string> $broadcasterIds @return list<string> */
    public function channelUrlsForBroadcasterIds(array $broadcasterIds): array
    {
        if ($broadcasterIds === []) return [];
        $query = implode('&', array_map(static fn (string $id): string => 'id='.rawurlencode($id), array_values(array_unique($broadcasterIds))));
        $response = $this->http()->withHeaders($this->appHeaders())->get('https://api.twitch.tv/helix/users?'.$query)->throw()->json();
        $urls = [];
        foreach (($response['data'] ?? []) as $user) {
            if (is_string($user['login'] ?? null)) $urls[] = 'https://www.twitch.tv/'.strtolower($user['login']);
        }
        return $urls;
    }

    /** @return array{title: string, game_name: string, thumbnail_url: string, stream_id: string}|null */
    public function liveStreamDetails(string $broadcasterId): ?array
    {
        if (! preg_match('/^[0-9]{1,20}$/', $broadcasterId)) return null;
        $headers = $this->appHeaders(3);
        $response = $this->http(3)->withHeaders($headers)
            ->get('https://api.twitch.tv/helix/streams?user_id='.rawurlencode($broadcasterId))
            ->throw()->json();
        $stream = $response['data'][0] ?? null;
        if (! is_array($stream) || (string) ($stream['user_id'] ?? '') !== $broadcasterId) return null;
        return [
            'title' => (string) ($stream['title'] ?? ''),
            'game_name' => (string) ($stream['game_name'] ?? ''),
            'thumbnail_url' => (string) ($stream['thumbnail_url'] ?? ''),
            'stream_id' => (string) ($stream['id'] ?? ''),
        ];
    }

    /** @param list<string> $broadcasterIds */
    public function syncStreamOnlineSubscriptions(array $broadcasterIds): void
    {
        $clientId = (string) config('services.twitch.client_id', '');
        $clientSecret = (string) config('services.twitch.client_secret', '');
        $callback = (string) config('services.twitch.eventsub_callback', '');
        $secret = (string) config('services.twitch.eventsub_secret', '');
        if ($clientId === '' || $clientSecret === '' || ! str_starts_with($callback, 'https://') || strlen($secret) < 10 || strlen($secret) > 100) {
            throw new RuntimeException('Twitch EventSub credentials, HTTPS callback, or signing secret are not configured.');
        }

        $headers = $this->appHeaders();
        $existing = [];
        $cursor = null;
        do {
            $query = ['type' => 'stream.online', 'first' => 100];
            if ($cursor) $query['after'] = $cursor;
            $response = $this->http()->withHeaders($headers)->get('https://api.twitch.tv/helix/eventsub/subscriptions', $query)->throw()->json();
            foreach (($response['data'] ?? []) as $subscription) {
                $condition = $subscription['condition'] ?? [];
                if (($subscription['type'] ?? null) === 'stream.online' && ($subscription['transport']['callback'] ?? null) === $callback) {
                    $broadcasterId = (string) ($condition['broadcaster_user_id'] ?? '');
                    $subscriptionId = $subscription['id'] ?? null;
                    if ($broadcasterId !== '' && is_string($subscriptionId)) {
                        $existing['id:'.$broadcasterId] = [
                            'broadcaster_id' => $broadcasterId,
                            'subscription_id' => $subscriptionId,
                            'status' => (string) ($subscription['status'] ?? ''),
                        ];
                    }
                }
            }
            $cursor = $response['pagination']['cursor'] ?? null;
        } while (is_string($cursor) && $cursor !== '');

        $desiredIds = array_values(array_unique(array_map('strval', $broadcasterIds)));
        foreach ($desiredIds as $broadcasterId) {
            if (! preg_match('/^[0-9]{1,20}$/', $broadcasterId)) {
                throw new RuntimeException('Twitch returned an invalid broadcaster user ID.');
            }
        }
        $desired = array_fill_keys(array_map(static fn (string $id): string => 'id:'.$id, $desiredIds), true);
        foreach ($existing as $key => $subscription) {
            if (! isset($desired[$key]) || ! in_array($subscription['status'], ['enabled', 'webhook_callback_verification_pending'], true)) {
                $subscriptionId = urlencode($subscription['subscription_id']);
                $this->http()->withHeaders($headers)->delete('https://api.twitch.tv/helix/eventsub/subscriptions?id='.$subscriptionId)->throw();
                unset($existing[$key]);
            }
        }
        foreach ($desiredIds as $broadcasterId) {
            if (isset($existing['id:'.$broadcasterId])) continue;
            $this->http()->withHeaders($headers)->post('https://api.twitch.tv/helix/eventsub/subscriptions', [
                'type' => 'stream.online',
                'version' => '1',
                'condition' => ['broadcaster_user_id' => $broadcasterId],
                'transport' => ['method' => 'webhook', 'callback' => $callback, 'secret' => $secret],
            ])->throw();
        }
    }

    /** @return array<string, string> */
    private function appHeaders(int $timeoutSeconds = 10): array
    {
        $clientId = (string) config('services.twitch.client_id', '');
        $clientSecret = (string) config('services.twitch.client_secret', '');
        if ($clientId === '' || $clientSecret === '') throw new RuntimeException('Twitch application credentials are not configured.');
        $tokenResponse = $this->http($timeoutSeconds)->asForm()->post('https://id.twitch.tv/oauth2/token', [
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
            'grant_type' => 'client_credentials',
        ])->throw()->json();
        $token = $tokenResponse['access_token'] ?? null;
        if (! is_string($token) || $token === '') throw new RuntimeException('Twitch did not return an app access token.');
        return ['Client-Id' => $clientId, 'Authorization' => 'Bearer '.$token];
    }

    private function http(int $timeoutSeconds = 10): PendingRequest
    {
        return Http::timeout($timeoutSeconds)->withOptions([
            'verify' => config('services.twitch.ca_bundle') ?: true,
        ])->withMiddleware(static function (callable $handler): callable {
            return static function ($request, array $options) use ($handler) {
                $method = $request->getMethod();
                $url = (string) $request->getUri();
                $requestBody = (string) $request->getBody();
                if ($request->getBody()->isSeekable()) $request->getBody()->rewind();
                Log::info('Twitch API request.', [
                    'method' => $method,
                    'url' => $url,
                    'headers' => self::redactHeaders($request->getHeaders()),
                    'body' => self::redactBody($requestBody, $request->getHeaderLine('Content-Type')),
                ]);

                return $handler($request, $options)->then(
                    static function ($response) use ($method, $url) {
                        $responseBody = (string) $response->getBody();
                        if ($response->getBody()->isSeekable()) $response->getBody()->rewind();
                        Log::info('Twitch API response.', [
                            'method' => $method,
                            'url' => $url,
                            'status' => $response->getStatusCode(),
                            'headers' => self::redactHeaders($response->getHeaders()),
                            'body' => self::redactBody($responseBody, $response->getHeaderLine('Content-Type')),
                        ]);
                        return $response;
                    },
                    static function ($error) use ($method, $url) {
                        Log::error('Twitch API request failed without a response.', [
                            'method' => $method,
                            'url' => $url,
                            'error' => $error->getMessage(),
                        ]);
                        throw $error;
                    },
                );
            };
        });
    }

    /** @param array<string, list<string>> $headers @return array<string, mixed> */
    private static function redactHeaders(array $headers): array
    {
        $redacted = [];
        foreach ($headers as $name => $values) {
            $redacted[$name] = in_array(strtolower($name), ['authorization', 'client-id', 'set-cookie'], true)
                ? '[REDACTED]'
                : $values;
        }
        return $redacted;
    }

    private static function redactBody(string $body, string $contentType): mixed
    {
        if ($body === '') return null;
        if (str_contains(strtolower($contentType), 'json')) {
            $decoded = json_decode($body, true);
            return json_last_error() === JSON_ERROR_NONE ? self::redactValues($decoded) : '[unparseable JSON body]';
        }
        if (str_contains(strtolower($contentType), 'application/x-www-form-urlencoded')) {
            parse_str($body, $decoded);
            return self::redactValues($decoded);
        }
        return $body;
    }

    private static function redactValues(mixed $value): mixed
    {
        if (! is_array($value)) return $value;
        $redacted = [];
        foreach ($value as $key => $item) {
            $normalizedKey = strtolower((string) $key);
            $redacted[$key] = in_array($normalizedKey, ['client_secret', 'secret', 'access_token', 'refresh_token', 'authorization'], true)
                ? '[REDACTED]'
                : self::redactValues($item);
        }
        return $redacted;
    }
}
