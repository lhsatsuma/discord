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
use App\Models\TriviaMember;
use App\Services\DashboardGuilds;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Redis;
use Throwable;

class TriviaAnswerResetController extends Controller
{
    use AuthorizesGuild;

    public function __invoke(Request $request, string $serverId, DashboardGuilds $dashboardGuilds): JsonResponse
    {
        [$guild, $error] = $this->authorizedGuild($request, $serverId, $dashboardGuilds);
        if ($error) {
            return $error;
        }

        try {
            $identity = $request->attributes->get('dashboard.session')['identity'];
            $deletedAnswers = TriviaMember::resetForServer($serverId);
            $botId = (string) config('services.discord.bot_id');

            if ($botId === '' || $botId === '0') {
                Log::warning('Trivia answers were reset but the leaderboard cache could not be cleared because the Discord bot ID is missing.', [
                    'server_id' => $serverId,
                    'deleted_answers' => $deletedAnswers,
                ]);
            } else {
                try {
                    Redis::connection('bot_cache')->del('discord-bot:trivia-rank:v1:'.$botId.':'.$serverId);
                } catch (Throwable $cacheError) {
                    Log::warning('Trivia answers were reset but the leaderboard cache could not be cleared.', [
                        'server_id' => $serverId,
                        'message' => $cacheError->getMessage(),
                    ]);
                }
            }

            Log::info('Trivia answers reset from dashboard.', [
                'server_id' => $serverId,
                'discord_user_id' => (string) $identity['id'],
                'deleted_answers' => $deletedAnswers,
            ]);

            return response()->json(['ok' => true, 'deleted_answers' => $deletedAnswers]);
        } catch (Throwable $error) {
            Log::error('Could not reset trivia answers.', ['server_id' => $serverId, 'message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not reset trivia answers.'], 500);
        }
    }
}