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

namespace App\Http\Controllers;

use App\Models\GameCategory;
use App\Models\HangmanHint;
use App\Models\HangmanWord;
use App\Services\DashboardGuilds;
use App\Services\DashboardSuperadmin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class HangmanContentController extends Controller
{
    private const DIFFICULTIES = ['easy' => 1, 'medium' => 2, 'hard' => 3];

    public function libraryWords(Request $request, DashboardSuperadmin $dashboardSuperadmin): JsonResponse
    {
        $filters = $request->validate([
            'locale' => ['nullable', 'in:en-US,pt-BR'],
            'category' => ['nullable', 'uuid'],
            'difficulty' => ['nullable', 'integer', 'between:1,3'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $session = $request->attributes->get('dashboard.session');
        $includePending = $dashboardSuperadmin->isUser((string) ($session['identity']['id'] ?? ''));

        try {
            $locale = isset($filters['locale']) ? (string) $filters['locale'] : null;
            $words = HangmanWord::query()
                ->select(['id', 'category', 'word', 'difficulty', 'approved'])
                ->with([
                    'gameCategory:id,locale,description,approved',
                    'hints:id,word,position,hint',
                ])
                ->when(! $includePending, static fn ($query) => $query
                    ->where('approved', true)
                    ->whereHas('gameCategory', static fn ($categoryQuery) => $categoryQuery->where('approved', true)))
                ->when($locale !== null, static fn ($query) => $query->whereHas(
                    'gameCategory',
                    static fn ($categoryQuery) => $categoryQuery->where('locale', $locale)
                ))
                ->when(isset($filters['category']), static fn ($query) => $query->where('category', (string) $filters['category']))
                ->when(isset($filters['difficulty']), static fn ($query) => $query->where('difficulty', (int) $filters['difficulty']))
                ->orderBy('word')
                ->paginate(20, ['id', 'category', 'word', 'difficulty', 'approved'], 'page', isset($filters['page']) ? (int) $filters['page'] : 1);

            return response()->json([
                'categories' => GameCategory::dashboardLibrary($includePending, $locale)
                    ->map(static fn (GameCategory $category): array => [
                        'id' => (string) $category->id,
                        'locale' => (string) $category->locale,
                        'short_description' => (string) $category->short_description,
                        'description' => (string) $category->description,
                        'approved' => (bool) $category->approved,
                    ])->all(),
                'words' => $words->through(static fn (HangmanWord $word): array => [
                    'id' => (string) $word->id,
                    'word' => (string) $word->word,
                    'difficulty' => (int) $word->difficulty,
                    'approved' => (bool) $word->approved,
                    'category' => [
                        'id' => (string) $word->gameCategory->id,
                        'locale' => (string) $word->gameCategory->locale,
                        'description' => (string) $word->gameCategory->description,
                        'approved' => (bool) $word->gameCategory->approved,
                    ],
                    'hints' => $includePending ? $word->hints->map(static fn (HangmanHint $hint): array => [
                        'position' => (int) $hint->position,
                        'hint' => (string) $hint->hint,
                    ])->values()->all() : [],
                ])->toArray(),
            ]);
        } catch (Throwable $error) {
            Log::error('Could not load Hangman words for the dashboard library.', [
                'discord_user_id' => (string) ($session['identity']['id'] ?? ''),
                'message' => $error->getMessage(),
            ]);

            return response()->json(['message' => 'Could not load Hangman words.'], 500);
        }
    }

    public function storeWord(
        Request $request,
        DashboardSuperadmin $dashboardSuperadmin,
        DashboardGuilds $dashboardGuilds
    ): JsonResponse
    {
        if (! $this->canSubmitSharedContent($request, $dashboardSuperadmin, $dashboardGuilds)) {
            return response()->json(['message' => 'Join or manage a configured server before submitting shared game content.'], 403);
        }

        $word = $request->validate($this->wordRules());
        $userId = (string) $request->attributes->get('dashboard.session')['identity']['id'];

        return $this->submitWordBatch([$word], $userId, $dashboardSuperadmin->isUser($userId));
    }

    public function importWords(
        Request $request,
        DashboardSuperadmin $dashboardSuperadmin,
        DashboardGuilds $dashboardGuilds
    ): JsonResponse
    {
        if (! $this->canSubmitSharedContent($request, $dashboardSuperadmin, $dashboardGuilds)) {
            return response()->json(['message' => 'Join or manage a configured server before submitting shared game content.'], 403);
        }

        $data = $request->validate([
            'words' => ['required', 'array', 'min:1', 'max:100'],
            'words.*.category' => ['required', 'uuid'],
            'words.*.difficulty' => ['required', 'in:easy,medium,hard'],
            'words.*.word' => ['required', 'string', 'max:255'],
            'words.*.hints' => ['required', 'array', 'min:1', 'max:4'],
            'words.*.hints.*' => ['required', 'string', 'max:1000'],
        ]);

        $userId = (string) $request->attributes->get('dashboard.session')['identity']['id'];

        return $this->submitWordBatch($data['words'], $userId, $dashboardSuperadmin->isUser($userId));
    }

    private function wordRules(): array
    {
        return [
            'category' => ['required', 'uuid'],
            'difficulty' => ['required', 'in:easy,medium,hard'],
            'word' => ['required', 'string', 'max:255'],
            'hints' => ['required', 'array', 'min:1', 'max:4'],
            'hints.*' => ['required', 'string', 'max:1000'],
        ];
    }

    /** @return array<string, list<string>> */
    private function canSubmitSharedContent(
        Request $request,
        DashboardSuperadmin $dashboardSuperadmin,
        DashboardGuilds $dashboardGuilds
    ): bool
    {
        $session = $request->attributes->get('dashboard.session', []);
        $userId = (string) ($session['identity']['id'] ?? '');

        if ($dashboardSuperadmin->isUser($userId)) {
            return true;
        }

        try {
            $guilds = $dashboardGuilds->configuredForUser(
                $userId,
                (string) ($session['access_token'] ?? '')
            );

            return $guilds !== [];
        } catch (Throwable) {
            return false;
        }
    }

    /** @param list<array{category: string, difficulty: string, word: string, hints: list<string>}> $words */
    private function submitWordBatch(array $words, string $userId, bool $includeAllPendingCategories): JsonResponse
    {
        try {
            $categoryIds = array_values(array_unique(array_map(static fn (array $word): string => (string) $word['category'], $words)));
            $availableCategoryIds = GameCategory::query()
                ->whereIn('id', $categoryIds)
                ->where(static function ($query) use ($userId, $includeAllPendingCategories): void {
                    $query->where('approved', true)
                        ->orWhere(static function ($pending) use ($userId, $includeAllPendingCategories): void {
                            $pending->where('approved', false);
                            if (! $includeAllPendingCategories) {
                                $pending->where('created_by', $userId);
                            }
                        });
                })
                ->pluck('id')
                ->map(static fn ($id): string => (string) $id)
                ->all();

            if (array_diff($categoryIds, $availableCategoryIds) !== []) {
                throw ValidationException::withMessages(['category' => 'Choose an approved game category or one of your pending category submissions.']);
            }

            $submittedKeys = [];
            foreach ($words as $index => $wordData) {
                $normalizedWord = mb_strtolower(trim((string) $wordData['word']));
                if ($normalizedWord === '') {
                    throw ValidationException::withMessages([count($words) === 1 ? 'word' : "words.$index.word" => 'Enter a word.']);
                }
                foreach ($wordData['hints'] as $hintIndex => $hint) {
                    if (trim((string) $hint) === '') {
                        $field = count($words) === 1 ? 'hints.'.$hintIndex : "words.$index.hints.$hintIndex";
                        throw ValidationException::withMessages([$field => 'Each hint must contain text.']);
                    }
                }
                $key = implode('|', [(string) $wordData['category'], (string) self::DIFFICULTIES[$wordData['difficulty']], $normalizedWord]);
                if (isset($submittedKeys[$key]) || HangmanWord::query()
                    ->where('category', $wordData['category'])
                    ->where('difficulty', self::DIFFICULTIES[$wordData['difficulty']])
                    ->whereRaw('LOWER(word) = ?', [$normalizedWord])
                    ->exists()) {
                    throw ValidationException::withMessages([count($words) === 1 ? 'word' : "words.$index.word" => 'This word already exists in that category and difficulty.']);
                }
                $submittedKeys[$key] = true;
            }

            DB::transaction(function () use ($words, $userId): void {
                foreach ($words as $wordData) {
                    $wordId = (string) Str::uuid();
                    HangmanWord::query()->create([
                        'id' => $wordId,
                        'created_by' => $userId,
                        'approved' => false,
                        'category' => (string) $wordData['category'],
                        'difficulty' => self::DIFFICULTIES[(string) $wordData['difficulty']],
                        'word' => trim((string) $wordData['word']),
                        'max_trys' => 6,
                    ]);

                    foreach (array_values($wordData['hints']) as $index => $hint) {
                        HangmanHint::query()->create([
                            'id' => (string) Str::uuid(),
                            'created_by' => $userId,
                            'word' => $wordId,
                            'position' => $index + 1,
                            'hint' => trim((string) $hint),
                        ]);
                    }
                }
            });

            Log::info('Hangman words submitted for superadmin approval.', [
                'word_count' => count($words),
                'discord_user_id' => $userId,
            ]);

            return response()->json(['ok' => true, 'pending_approval' => true, 'submitted' => count($words)], 201);
        } catch (ValidationException $error) {
            throw $error;
        } catch (Throwable $error) {
            Log::error('Could not submit Hangman words.', ['message' => $error->getMessage()]);

            return response()->json(['message' => 'Could not submit Hangman words.'], 500);
        }
    }
}
