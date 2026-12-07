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

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['id', 'created_at', 'updated_at', 'created_by', 'approved', 'category', 'question', 'explanation', 'difficulty'])]
class TriviaQuestion extends Model
{
    protected $table = 'trivia_questions';

    protected $keyType = 'string';

    public $incrementing = false;

    protected function casts(): array
    {
        return [
            'approved' => 'boolean',
            'difficulty' => 'integer',
        ];
    }

    public function triviaCategory(): BelongsTo
    {
        return $this->belongsTo(GameCategory::class, 'category', 'id');
    }

    public function alternatives(): HasMany
    {
        return $this->hasMany(TriviaAlternative::class, 'question', 'id');
    }

    public static function dashboardLibrary(
        bool $includePending,
        ?string $locale,
        ?string $categoryId,
        ?int $difficulty,
        int $page
    ): LengthAwarePaginator {
        return static::query()
            ->select(['id', 'category', 'question', 'explanation', 'difficulty', 'approved'])
            ->with([
                'triviaCategory:id,locale,description,approved',
                'alternatives:id,question,description,correct_answer',
            ])
            ->when(! $includePending, static fn ($query) => $query
                ->where('approved', true)
                ->whereHas('triviaCategory', static fn ($categoryQuery) => $categoryQuery->where('approved', true)))
            ->when($locale !== null, static fn ($query) => $query->whereHas(
                'triviaCategory',
                static fn ($categoryQuery) => $categoryQuery->where('locale', $locale)
            ))
            ->when($categoryId !== null, static fn ($query) => $query->where('category', $categoryId))
            ->when($difficulty !== null, static fn ($query) => $query->where('difficulty', $difficulty))
            ->orderBy('question')
            ->paginate(20, ['id', 'category', 'question', 'explanation', 'difficulty', 'approved'], 'page', $page);
    }
}
