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

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable([
    'id', 'created_at', 'updated_at', 'created_by', 'question', 'answer', 'server', 'user_id',
    'correct_answer', 'answered', 'seconds_spent', 'points',
])]
class TriviaMember extends Model
{
    protected $table = 'trivia_members';

    protected $keyType = 'string';

    public $incrementing = false;

    /** Delete all saved Trivia progress and points for one server. */
    public static function resetForServer(string $serverId): int
    {
        return static::query()->where('server', $serverId)->delete();
    }

    protected function casts(): array
    {
        return [
            'correct_answer' => 'boolean',
            'answered' => 'boolean',
            'seconds_spent' => 'decimal:3',
            'points' => 'decimal:3',
        ];
    }
}
