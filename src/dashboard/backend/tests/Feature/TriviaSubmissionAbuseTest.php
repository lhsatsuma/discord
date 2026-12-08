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

use App\Services\DashboardJwt;
use App\Services\DashboardGuilds;
use Tests\TestCase;

class TriviaSubmissionAbuseTest extends TestCase
{
    public function test_user_without_any_configured_guild_cannot_submit_global_category(): void
    {
        $this->mock(DashboardJwt::class, function ($mock): void {
            $mock->shouldReceive('resolve')->once()->with('test-token')->andReturn([
                'identity' => ['id' => '12345678901234567'],
                'guilds' => [['id' => 'stale-guild']],
                'access_token' => 'test-access-token',
            ]);
        });
        $this->mock(DashboardGuilds::class, function ($mock): void {
            $mock->shouldReceive('configuredForUser')
                ->once()
                ->with('12345678901234567', 'test-access-token')
                ->andReturn([]);
        });

        $this->withToken('test-token')
            ->postJson('/api/trivia/categories', [
                'locale' => 'en-US',
                'short_description' => 'test',
                'description' => 'Test category',
            ])
            ->assertForbidden();
    }

    public function test_user_with_revoked_current_guild_cannot_submit_hangman_word(): void
    {
        $this->mock(DashboardJwt::class, function ($mock): void {
            $mock->shouldReceive('resolve')->once()->with('test-token')->andReturn([
                'identity' => ['id' => '12345678901234567'],
                'guilds' => [['id' => 'stale-guild']],
                'access_token' => 'test-access-token',
            ]);
        });
        $this->mock(DashboardGuilds::class, function ($mock): void {
            $mock->shouldReceive('configuredForUser')
                ->once()
                ->with('12345678901234567', 'test-access-token')
                ->andReturn([]);
        });

        $this->withToken('test-token')
            ->postJson('/api/hangman/words', [
                'category' => '00000000-0000-4000-8000-000000000001',
                'difficulty' => 'easy',
                'word' => 'test',
                'hints' => ['hint'],
            ])
            ->assertForbidden();
    }
}
