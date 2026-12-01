<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['id', 'created_at', 'updated_at', 'created_by', 'approved', 'category', 'difficulty', 'word', 'max_trys'])]
class HangmanWord extends Model
{
    protected $table = 'hangman_words';

    protected $keyType = 'string';

    public $incrementing = false;

    protected function casts(): array
    {
        return ['approved' => 'boolean', 'difficulty' => 'integer', 'max_trys' => 'integer'];
    }

    public function gameCategory(): BelongsTo
    {
        return $this->belongsTo(GameCategory::class, 'category', 'id');
    }

    /** @return HasMany<HangmanHint, $this> */
    public function hints(): HasMany
    {
        return $this->hasMany(HangmanHint::class, 'word', 'id')->orderBy('position');
    }

}
