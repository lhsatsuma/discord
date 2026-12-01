<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('trivia_questions') || ! Schema::hasTable('games_categorys')) {
            return;
        }

        Schema::table('trivia_questions', function (Blueprint $table): void {
            $table->dropForeign('trivia_questions_category_foreign');
            $table->foreign('category', 'trivia_questions_category_foreign')
                ->references('id')
                ->on('games_categorys');
        });
    }

    public function down(): void
    {
        // The preceding table rename migration restores trivia_categorys on rollback.
        // If it has already been restored, point the foreign key back to it.
        if (! Schema::hasTable('trivia_questions') || ! Schema::hasTable('trivia_categorys')) {
            return;
        }

        Schema::table('trivia_questions', function (Blueprint $table): void {
            $table->dropForeign('trivia_questions_category_foreign');
            $table->foreign('category', 'trivia_questions_category_foreign')
                ->references('id')
                ->on('trivia_categorys');
        });
    }
};
