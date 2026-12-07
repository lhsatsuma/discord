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

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class DashboardJwt
{
    private const DEFAULT_TTL_SECONDS = 3600;

    private const REMEMBER_TTL_SECONDS = 604800;

    private function secret(): string
    {
        $key = (string) config('app.key');

        return str_starts_with($key, 'base64:') ? (string) base64_decode(substr($key, 7)) : $key;
    }

    public function issue(array $identity, array $oauth, array $guilds = [], bool $remember = false): string
    {
        $jti = (string) Str::uuid();
        $now = time();
        $ttlSeconds = $remember ? self::REMEMBER_TTL_SECONDS : self::DEFAULT_TTL_SECONDS;
        $header = $this->encode(['alg' => 'HS256', 'typ' => 'JWT']);
        $payload = $this->encode([
            'sub' => (string) $identity['id'],
            'jti' => $jti,
            'iat' => $now,
            'exp' => $now + $ttlSeconds,
        ]);
        $unsigned = $header.'.'.$payload;
        Cache::put('dashboard:oauth:'.$jti, [
            'identity' => $identity,
            'guilds' => $guilds,
            'access_token' => $oauth['access_token'],
        ], now()->addSeconds($ttlSeconds));

        return $unsigned.'.'.rtrim(strtr(base64_encode(hash_hmac('sha256', $unsigned, $this->secret(), true)), '+/', '-_'), '=');
    }

    public function resolve(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }

        [$header, $payload, $signature] = $parts;
        $expected = rtrim(strtr(base64_encode(hash_hmac('sha256', $header.'.'.$payload, $this->secret(), true)), '+/', '-_'), '=');
        if (! hash_equals($expected, $signature)) {
            return null;
        }

        $claims = json_decode($this->decode($payload), true);
        if (! is_array($claims) || ! isset($claims['sub'], $claims['jti'], $claims['exp']) || $claims['exp'] < time()) {
            return null;
        }

        $session = Cache::get('dashboard:oauth:'.$claims['jti']);

        return is_array($session) && ($session['identity']['id'] ?? null) === $claims['sub'] ? $session : null;
    }

    public function revoke(string $token): void
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return;
        }
        $claims = json_decode($this->decode($parts[1]), true);
        if (is_array($claims) && isset($claims['jti'])) {
            Cache::forget('dashboard:oauth:'.$claims['jti']);
        }
    }

    private function encode(array $value): string
    {
        return rtrim(strtr(base64_encode(json_encode($value, JSON_THROW_ON_ERROR)), '+/', '-_'), '=');
    }

    private function decode(string $value): string
    {
        return (string) base64_decode(strtr($value, '-_', '+/'));
    }
}
