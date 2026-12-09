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
        if (! Schema::hasTable('servers')) {
            throw new \RuntimeException('The servers table is required before creating music queues.');
        }

        Schema::create('music_queue', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->timestamp('created_at')->default(DB::raw('CURRENT_TIMESTAMP'));
            $table->timestamp('updated_at')->default(DB::raw('CURRENT_TIMESTAMP'));
            $table->string('created_by')->default('SYSTEM');
            $table->string('server');
            $table->unique('server', 'music_queue_server_unique');
            $table->foreign('server')->references('id')->on('servers');
        });

        Schema::create('music_queue_songs', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->timestamp('created_at')->default(DB::raw('CURRENT_TIMESTAMP'));
            $table->timestamp('updated_at')->default(DB::raw('CURRENT_TIMESTAMP'));
            $table->string('created_by')->default('SYSTEM');
            $table->uuid('queue_id');
            $table->string('title', 500);
            $table->string('source', 20);
            $table->text('source_url');
            $table->unsignedInteger('duration_seconds');
            $table->unsignedInteger('queue_number');
            $table->boolean('skipped')->default(false);
            $table->boolean('played')->default(false);
            $table->text('file_path')->nullable();
            $table->unique(['queue_id', 'queue_number'], 'music_queue_songs_queue_number_unique');
            $table->index(['queue_id', 'skipped', 'played', 'queue_number'], 'music_queue_songs_order_idx');
            $table->foreign('queue_id')->references('id')->on('music_queue')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('music_queue_songs');
        Schema::dropIfExists('music_queue');
    }
};
