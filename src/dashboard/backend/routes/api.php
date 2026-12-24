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

use App\Http\Controllers\AdminConfigController;
use App\Http\Controllers\DashboardAuthController;
use App\Http\Controllers\HangmanContentController;
use App\Http\Controllers\SuperadminController;
use App\Http\Controllers\TriviaContentController;
use App\Http\Controllers\TwitchWebhookController;
use Illuminate\Support\Facades\Route;

Route::get('/auth/discord', [DashboardAuthController::class, 'redirect'])->middleware('throttle:10,1');
Route::post('/auth/exchange', [DashboardAuthController::class, 'exchangeCode'])->middleware('throttle:5,1');
Route::post('/auth/callback-failure', [DashboardAuthController::class, 'callbackFailure'])->middleware('throttle:10,1');
Route::get('/public-config', [DashboardAuthController::class, 'publicConfig']);
Route::post('/webhooks/twitch', [TwitchWebhookController::class, 'handle'])->middleware('throttle:120,1');
Route::middleware(['dashboard.jwt', 'throttle:120,1'])->group(function (): void {
    Route::get('/me', [DashboardAuthController::class, 'me']);
    Route::post('/logout', [DashboardAuthController::class, 'logout']);
    Route::get('/trivia/library', [TriviaContentController::class, 'library']);
    Route::get('/trivia/library/categories', [TriviaContentController::class, 'libraryCategories']);
    Route::get('/games/library/categories', [TriviaContentController::class, 'libraryCategories']);
    Route::get('/trivia/library/questions', [TriviaContentController::class, 'library']);
    Route::get('/trivia/submission-categories', [TriviaContentController::class, 'submissionCategories']);
    Route::get('/games/submission-categories', [TriviaContentController::class, 'submissionCategories']);
    Route::post('/trivia/categories', [TriviaContentController::class, 'storeLibraryCategory'])->middleware('throttle:10,1');
    Route::post('/games/categories', [TriviaContentController::class, 'storeLibraryCategory'])->middleware('throttle:10,1');
    Route::post('/trivia/questions', [TriviaContentController::class, 'storeLibraryQuestion'])->middleware('throttle:10,1');
    Route::post('/trivia/questions/import', [TriviaContentController::class, 'importLibraryQuestions'])->middleware('throttle:10,1');
    Route::get('/hangman/library/words', [HangmanContentController::class, 'libraryWords']);
    Route::post('/hangman/words', [HangmanContentController::class, 'storeWord'])->middleware('throttle:10,1');
    Route::post('/hangman/words/import', [HangmanContentController::class, 'importWords'])->middleware('throttle:10,1');
    Route::get('/servers', [AdminConfigController::class, 'servers']);
    Route::get('/servers/{serverId}/config', [AdminConfigController::class, 'show']);
    Route::put('/servers/{serverId}/config', [AdminConfigController::class, 'update']);
    Route::get('/servers/{serverId}/config/{group}', [AdminConfigController::class, 'showGroup']);
    Route::put('/servers/{serverId}/config/{group}', [AdminConfigController::class, 'updateGroup']);
    Route::delete('/servers/{serverId}/trivia/answers', [AdminConfigController::class, 'resetTriviaAnswers']);
    Route::get('/servers/{serverId}/trivia/content', [TriviaContentController::class, 'categories']);
    Route::post('/servers/{serverId}/trivia/categories', [TriviaContentController::class, 'storeCategory']);
    Route::post('/servers/{serverId}/trivia/questions', [TriviaContentController::class, 'storeQuestion']);
    Route::post('/servers/{serverId}/trivia/questions/import', [TriviaContentController::class, 'importQuestions']);
    Route::get('/superadmin/status', [SuperadminController::class, 'status']);
    Route::get('/superadmin/logs/{process}', [SuperadminController::class, 'logs'])->where('process', 'app|scheduler');
    Route::get('/superadmin/trivia/review', [SuperadminController::class, 'triviaReview']);
    Route::get('/superadmin/games/review', [SuperadminController::class, 'triviaReview']);
    Route::post('/superadmin/trivia/categories/{categoryId}/approve', [SuperadminController::class, 'approveTriviaCategory']);
    Route::delete('/superadmin/trivia/categories/{categoryId}', [SuperadminController::class, 'rejectTriviaCategory']);
    Route::post('/superadmin/games/categories/{categoryId}/approve', [SuperadminController::class, 'approveTriviaCategory']);
    Route::delete('/superadmin/games/categories/{categoryId}', [SuperadminController::class, 'rejectTriviaCategory']);
    Route::post('/superadmin/trivia/questions/{questionId}/approve', [SuperadminController::class, 'approveTriviaQuestion']);
    Route::delete('/superadmin/trivia/questions/{questionId}', [SuperadminController::class, 'rejectTriviaQuestion']);
    Route::post('/superadmin/hangman/words/{wordId}/approve', [SuperadminController::class, 'approveHangmanWord']);
    Route::delete('/superadmin/hangman/words/{wordId}', [SuperadminController::class, 'rejectHangmanWord']);
});
