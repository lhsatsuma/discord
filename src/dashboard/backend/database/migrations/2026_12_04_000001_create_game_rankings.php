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

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('game_rankings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->timestamp('created_at')->default(DB::raw('CURRENT_TIMESTAMP'));
            $table->timestamp('updated_at')->default(DB::raw('CURRENT_TIMESTAMP'));
            $table->string('created_by')->default('SYSTEM');
            $table->string('server');
            $table->string('user_id');
            $table->decimal('points', 16, 3)->default(0);
            $table->unique(['server', 'user_id'], 'game_rankings_server_user_unique');
            $table->index(['server', 'points'], 'game_rankings_server_points_idx');
            $table->foreign('server')->references('id')->on('servers');
            $table->foreign(['server', 'user_id'])->references(['server', 'user_id'])->on('server_members');
        });

        DB::statement("INSERT INTO game_rankings (id, created_at, updated_at, created_by, server, user_id, points)
            SELECT gen_random_uuid(), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'SYSTEM', scores.server, scores.user_id, SUM(scores.points)
            FROM (
                SELECT server, user_id, points FROM trivia_members WHERE answered = true
                UNION ALL
                SELECT server, user_id, points FROM hangman_members
            ) AS scores
            GROUP BY scores.server, scores.user_id
            HAVING SUM(scores.points) <> 0");
    }

    public function down(): void
    {
        Schema::dropIfExists('game_rankings');
    }
};
