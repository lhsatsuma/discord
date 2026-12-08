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

namespace Tests\Feature;

use Tests\TestCase;

class TwitchWebhookSecurityTest extends TestCase
{
    public function test_stale_signed_eventsub_delivery_is_rejected(): void
    {
        $secret = 'test-eventsub-secret';
        $messageId = 'stale-delivery-id';
        $timestamp = now()->subMinutes(11)->utc()->toIso8601String();
        $body = '{}';
        $signature = 'sha256='.hash_hmac('sha256', $messageId.$timestamp.$body, $secret);

        config(['services.twitch.eventsub_secret' => $secret]);

        $response = $this->call(
            'POST',
            '/api/webhooks/twitch',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_TWITCH_EVENTSUB_MESSAGE_ID' => $messageId,
                'HTTP_TWITCH_EVENTSUB_MESSAGE_TYPE' => 'notification',
                'HTTP_TWITCH_EVENTSUB_MESSAGE_TIMESTAMP' => $timestamp,
                'HTTP_TWITCH_EVENTSUB_MESSAGE_SIGNATURE' => $signature,
            ],
            $body
        );

        $response->assertStatus(403);
        $response->assertJson(['message' => 'Invalid EventSub timestamp.']);
    }
}
