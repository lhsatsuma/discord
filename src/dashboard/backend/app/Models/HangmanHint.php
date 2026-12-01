<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['id', 'created_at', 'updated_at', 'created_by', 'word', 'position', 'hint'])]
class HangmanHint extends Model
{
    protected $table = 'hangman_hints';

    protected $keyType = 'string';

    public $incrementing = false;

    protected function casts(): array
    {
        return ['position' => 'integer'];
    }

    public function hangmanWord(): BelongsTo
    {
        return $this->belongsTo(HangmanWord::class, 'word', 'id');
    }
}
