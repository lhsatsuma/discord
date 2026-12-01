<?php

namespace Tests\Feature;

use App\Services\DashboardJwt;
use Tests\TestCase;

class TriviaSubmissionAbuseTest extends TestCase
{
    public function test_user_without_any_configured_guild_cannot_submit_global_category(): void
    {
        $this->mock(DashboardJwt::class, function ($mock): void {
            $mock->shouldReceive('resolve')->once()->with('test-token')->andReturn([
                'identity' => ['id' => '12345678901234567'],
                'guilds' => [],
            ]);
        });

        $this->withToken('test-token')
            ->postJson('/api/trivia/categories', [
                'locale' => 'en-US',
                'short_description' => 'test',
                'description' => 'Test category',
            ])
            ->assertForbidden();
    }
}
