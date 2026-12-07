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

import type {ActionRowBuilder, ButtonBuilder, EmbedBuilder, Message, User} from 'discord.js';
import type {hangmanWordRecord} from '#models/hangman_words.ts';

export type HangmanGameEndReason = 'won' | 'lost' | 'timeout';
export type HangmanPlayerState = {user: User; guesses: number; wrongGuesses: number; hintsUsed: number};
export type HangmanGameState = {
    id: string;
    word: hangmanWordRecord;
    players: HangmanPlayerState[];
    currentPlayerIndex: number;
    guessedLetters: Set<string>;
    guessedWords: Set<string>;
    wrongLetters: Set<string>;
    wrongWords: Set<string>;
    wrongGuessCount: number;
    hintsRevealed: number;
    winnerId: string | null;
    endReason: HangmanGameEndReason | null;
    startedAt: number;
    guessModalId: string | null;
};

export type HangmanGameSession = {
    state: HangmanGameState;
    message: Message;
    isSolved(): boolean;
    advanceTurn(): void;
    renderEmbed(): EmbedBuilder;
    buildButtons(): ActionRowBuilder<ButtonBuilder>[];
    notifyEnded(): void;
};

const activeHangmanGames = new Set<string>();
const activeHangmanSessions = new Map<string, HangmanGameSession>();

export function registerHangmanGame(gameId: string): void
{
    activeHangmanGames.add(gameId);
}

export function unregisterHangmanGame(gameId: string): void
{
    activeHangmanGames.delete(gameId);
    activeHangmanSessions.delete(gameId);
}

export function isHangmanGameActive(gameId: string): boolean
{
    return activeHangmanGames.has(gameId);
}

export function setHangmanGameSession(gameId: string, session: HangmanGameSession): void
{
    if (activeHangmanGames.has(gameId)) activeHangmanSessions.set(gameId, session);
}

export function getHangmanGameSession(gameId: string): HangmanGameSession | undefined
{
    return activeHangmanGames.has(gameId) ? activeHangmanSessions.get(gameId) : undefined;
}
