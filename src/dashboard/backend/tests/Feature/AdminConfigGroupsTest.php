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

use App\Models\AdminChannel;
use App\Models\BirthdayChannel;
use App\Models\ForbiddenChannel;
use App\Models\Server;
use App\Models\ServerConfig;
use App\Services\DashboardGuilds;
use App\Services\DashboardJwt;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class AdminConfigGroupsTest extends TestCase
{
    use RefreshDatabase;

    private const SERVER_ID = '123456789012345678';

    private function token(): string
    {
        return app(DashboardJwt::class)->issue(
            ['id' => '1', 'username' => 'tester'],
            ['access_token' => 'token'],
            [['id' => self::SERVER_ID, 'name' => 'Test', 'permissions' => 8]],
        );
    }

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();

        $guilds = $this->createMock(DashboardGuilds::class);
        $guilds->method('configuredForUser')->willReturn([
            ['id' => self::SERVER_ID, 'name' => 'Test', 'icon' => null],
        ]);
        $this->app->instance(DashboardGuilds::class, $guilds);

        $this->seedServer();
    }

    private function seedServer(): void
    {
        Server::query()->create([
            'id' => self::SERVER_ID,
            'name' => 'Test Server',
            'active' => true,
            'created_at' => now(),
            'updated_at' => now(),
            'created_by' => 'SYSTEM',
        ]);
    }

    private function putConfig(string $group, array $payload)
    {
        return $this->putJson('/api/servers/'.self::SERVER_ID.'/config/'.$group, $payload, [
            'Authorization' => 'Bearer '.$this->token(),
        ]);
    }

    private function getConfig(string $group)
    {
        return $this->getJson('/api/servers/'.self::SERVER_ID.'/config/'.$group, [
            'Authorization' => 'Bearer '.$this->token(),
        ]);
    }

    public function test_group_endpoints_round_trip(): void
    {
        $this->putConfig('locale', ['locale' => 'pt-BR'])->assertOk()->assertJson(['ok' => true]);
        $this->getConfig('locale')->assertOk()->assertJson(['locale' => 'pt-BR']);

        $this->putConfig('memes', ['reddit_odd_memes' => 7, 'subreddits_memes' => ['a', 'b']])->assertOk();
        $this->getConfig('memes')->assertOk()->assertJson(['reddit_odd_memes' => 7, 'subreddits_memes' => ['a', 'b']]);

        $this->putConfig('autoban', ['autoban_del_period' => 120, 'autoban_punishment' => 'mute', 'autoban_mute_days' => 3])
            ->assertOk();
        $this->getConfig('autoban')->assertOk()->assertJson([
            'autoban_del_period' => 120,
            'autoban_punishment' => 'mute',
            'autoban_mute_days' => 3,
        ]);

        $this->putConfig('voice', ['send_voice_update' => true])->assertOk();
        $this->getConfig('voice')->assertOk()->assertJson(['send_voice_update' => true]);

        $this->putConfig('court', ['court_vote_hours' => 48])->assertOk();
        $this->getConfig('court')->assertOk()->assertJson(['court_vote_hours' => 48]);
    }

    public function test_channel_rules_sync_tables(): void
    {
        $this->putConfig('channels', ['admin_channels' => ['111111111111111111']])->assertOk();
        $this->assertSame(['111111111111111111'], AdminChannel::channelIdsForServer(self::SERVER_ID));

        $this->putConfig('channels', ['forbidden_channels' => ['222222222222222222'], 'birthday_channels' => ['333333333333333333']])
            ->assertOk();
        $this->assertSame(['222222222222222222'], ForbiddenChannel::channelIdsForServer(self::SERVER_ID));
        $this->assertSame(['333333333333333333'], BirthdayChannel::channelIdsForServer(self::SERVER_ID));
    }

    public function test_rejects_unknown_group(): void
    {
        $this->putConfig('nope', ['locale' => 'en-US'])->assertStatus(422);
        $this->getConfig('nope')->assertStatus(422);
    }

    public function test_rejects_invalid_values(): void
    {
        $this->putConfig('autoban', ['autoban_mute_days' => 999])->assertStatus(422);
        $this->putConfig('court', ['court_vote_hours' => 0])->assertStatus(422);
    }
}