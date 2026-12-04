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
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['id', 'created_at', 'updated_at', 'created_by', 'approved', 'locale', 'short_description', 'description'])]
class GameCategory extends Model
{
    protected $table = 'games_categorys';

    protected $keyType = 'string';

    public $incrementing = false;

    /** @return Collection<int, self> */
    public static function catalog(): Collection
    {
        return static::query()
            ->select('games_categorys.id', 'games_categorys.short_description', 'games_categorys.description', 'games_categorys.locale')
            ->where('games_categorys.approved', true)
            ->whereHas('questions', static fn ($questions) => $questions->where('approved', true))
            ->orderBy('games_categorys.locale')
            ->orderBy('games_categorys.description')
            ->get();
    }

    /** @return Collection<int, self> */
    public static function dashboardLibrary(bool $includePending, ?string $locale): Collection
    {
        return static::query()
            ->when(! $includePending, static fn ($query) => $query->where('approved', true))
            ->when($locale !== null, static fn ($query) => $query->where('locale', $locale))
            ->orderBy('locale')
            ->orderBy('description')
            ->get(['id', 'locale', 'short_description', 'description', 'approved']);
    }

    /** @return list<string> */
    public static function idsForLocale(string $locale): array
    {
        return static::query()
            ->where('locale', $locale)
            ->where('approved', true)
            ->whereHas('questions', static fn ($questions) => $questions->where('approved', true))
            ->orderBy('description')
            ->pluck('id')
            ->map(static fn ($id): string => (string) $id)
            ->all();
    }

    public function questions(): HasMany
    {
        return $this->hasMany(TriviaQuestion::class, 'category', 'id');
    }

    public function hangmanWords(): HasMany
    {
        return $this->hasMany(HangmanWord::class, 'category', 'id');
    }

    protected function casts(): array
    {
        return ['approved' => 'boolean'];
    }
}
