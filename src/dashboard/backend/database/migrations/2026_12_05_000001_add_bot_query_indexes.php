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
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            throw new RuntimeException('Bot query indexes require PostgreSQL.');
        }

        foreach (['games_categorys', 'trivia_questions', 'trivia_alternatives', 'community_court_cases', 'game_rankings'] as $table) {
            if (! Schema::hasTable($table)) {
                throw new RuntimeException("Expected table {$table} before adding bot query indexes.");
            }
        }

        DB::statement(
            'CREATE INDEX games_categorys_approved_locale_description_idx '
            .'ON games_categorys (locale, description) WHERE approved = true'
        );
        DB::statement(
            'CREATE INDEX trivia_questions_approved_category_difficulty_idx '
            .'ON trivia_questions (category, difficulty) WHERE approved = true'
        );
        DB::statement(
            'CREATE INDEX trivia_alternatives_question_idx ON trivia_alternatives (question)'
        );
        DB::statement(
            "CREATE INDEX court_cases_voting_ends_idx ON community_court_cases (voting_ends_at) WHERE status = 'voting'"
        );
        DB::statement(
            "CREATE INDEX court_cases_history_idx ON community_court_cases (server, closed_at DESC NULLS LAST) WHERE status IN ('closed', 'cancelled', 'declined')"
        );
        DB::statement(
            'CREATE INDEX game_rankings_server_points_user_idx ON game_rankings (server, points DESC, user_id ASC)'
        );
    }

    public function down(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            throw new RuntimeException('Bot query indexes require PostgreSQL.');
        }

        DB::statement('DROP INDEX IF EXISTS game_rankings_server_points_user_idx');
        DB::statement('DROP INDEX IF EXISTS court_cases_history_idx');
        DB::statement('DROP INDEX IF EXISTS court_cases_voting_ends_idx');
        DB::statement('DROP INDEX IF EXISTS trivia_alternatives_question_idx');
        DB::statement('DROP INDEX IF EXISTS trivia_questions_approved_category_difficulty_idx');
        DB::statement('DROP INDEX IF EXISTS games_categorys_approved_locale_description_idx');
    }
};
