<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (Schema::hasTable('trivia_categorys') && ! Schema::hasTable('games_categorys')) {
            Schema::rename('trivia_categorys', 'games_categorys');
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('games_categorys') && ! Schema::hasTable('trivia_categorys')) {
            Schema::rename('games_categorys', 'trivia_categorys');
        }
    }
};
