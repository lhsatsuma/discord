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

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Redis;
use Throwable;

class BotProcessInfo
{
    /** @return array{available: bool, info: array<string, mixed>|null} */
    public function read(string $process): array
    {
        try {
            $value = Redis::connection('bot_cache')->get("ds-bot:{$process}:info");
        } catch (Throwable $error) {
            Log::warning('Could not read bot process info from Redis.', [
                'process' => $process,
                'message' => $error->getMessage(),
            ]);

            return ['available' => false, 'info' => null];
        }

        if (! is_string($value) || $value === '') {
            return ['available' => true, 'info' => null];
        }

        try {
            $info = json_decode($value, true, 512, JSON_THROW_ON_ERROR);
            if (! is_array($info)) {
                throw new \UnexpectedValueException('Bot process info must be an object.');
            }

            return ['available' => true, 'info' => $info];
        } catch (Throwable $error) {
            Log::warning('Bot process info in Redis is invalid.', [
                'process' => $process,
                'message' => $error->getMessage(),
            ]);

            return ['available' => false, 'info' => null];
        }
    }

    /** @param array<string, mixed> $info */
    public function heartbeatTimestamp(array $info): int|false
    {
        return isset($info['lastHeartbeatAt'])
            ? strtotime((string) $info['lastHeartbeatAt'])
            : false;
    }

    public function isHeartbeatFresh(int|false $timestamp, int $maxAgeSeconds = 360): bool
    {
        return $timestamp !== false && $timestamp >= time() - $maxAgeSeconds;
    }
}
