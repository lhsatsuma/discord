<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('hangman_words', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->timestamp('created_at')->default(DB::raw('CURRENT_TIMESTAMP'));
			$table->timestamp('updated_at')->default(DB::raw('CURRENT_TIMESTAMP'));
            $table->string('created_by')->default('SYSTEM');
            $table->uuid('category');
            $table->integer('difficulty')->comment('1 - easy, 2 - medium, 3 - hard');
            $table->string('word');
            $table->integer('max_trys')->default(6);
            $table->boolean('approved')->default(false);
            $table->foreign('category')->references('id')->on('games_categorys');
            $table->unique(['category', 'difficulty', 'word'], 'hangman_words_category_difficulty_word_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('hangman_words');
    }
};
