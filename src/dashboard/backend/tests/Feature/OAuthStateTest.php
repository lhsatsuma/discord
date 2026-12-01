<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class OAuthStateTest extends TestCase
{
    public function test_oauth_exchange_rejects_state_without_matching_browser_cookie(): void
    {
        Cache::put('dashboard:oauth-state:state-from-another-browser', true, now()->addMinutes(5));

        $this->postJson('/api/auth/exchange', [
            'code' => 'authorization-code',
            'state' => 'state-from-another-browser',
        ])->assertUnauthorized();
    }
}
