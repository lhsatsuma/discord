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

import log from '#includes/log.ts';
import model_base from '#models/base.ts';
import model_server_members from '#models/server_members.ts';
import model_hangman_members from '#models/hangman_members.ts';
import model_game_rankings from '#models/game_rankings.ts';

export interface hangmanWordRecord
{
    id: string;
    word: string;
    difficulty: number;
    hints: string[];
}

export interface hangmanPlayerResult
{
    userId: string;
    username: string;
    totalGuessed: number;
    points: number;
}

export default class model_hangman_words extends model_base
{
    table = 'hangman_words';

    async randomWord(locale: string, difficulty: number): Promise<hangmanWordRecord | null | false>
    {
        try {
            const result = await this.query(
                `SELECT word.id,
                        word.word,
                        word.difficulty,
                        array_agg(hint.hint ORDER BY hint.position) AS hints
                 FROM hangman_words AS word
                 INNER JOIN games_categorys AS category ON category.id = word.category
                 INNER JOIN hangman_hints AS hint ON hint.word = word.id
                 WHERE category.locale = $1 AND word.difficulty = $2 AND word.approved = true
                 GROUP BY word.id
                 ORDER BY random()
                 LIMIT 1`,
                [locale, difficulty]
            );
            if (!result.rows.length) return null;

            const row = result.rows[0] as {id: string; word: string; difficulty: number; hints: string[]};
            return {...row, difficulty: Number(row.difficulty), hints: row.hints.slice(0, 4)};
        } catch (error) {
            log.warning(`Could not choose a hangman word for ${locale} difficulty ${difficulty}: ${error}`);
            return false;
        }
    }

    async recordResults(serverId: string, wordId: string, players: hangmanPlayerResult[]): Promise<boolean>
    {
        const hangmanMembers = new model_hangman_members();
        try {
            const serverMembers = new model_server_members();
            if (!await hangmanMembers.beginTransaction()) return false;
            for (const player of players) {
                const memberSaved = await serverMembers.save({
                    server: serverId,
                    user_id: player.userId,
                    username: player.username.slice(0, 255),
                    created_by: player.userId,
                });
                if (!memberSaved) throw new Error(`Could not save server member ${player.userId}.`);
                const resultSaved = await hangmanMembers.save({
                    created_by: player.userId,
                    word: wordId,
                    server: serverId,
                    user_id: player.userId,
                    total_guessed: player.totalGuessed,
                    points: player.points,
                });
                if (!resultSaved) throw new Error(`Could not save Hangman result for ${player.userId}.`);
            }
            if (!await hangmanMembers.commit()) return false;
            const rankings = new model_game_rankings();
            for (const player of players) {
                if (player.points && !await rankings.addPoints(serverId, player.userId, player.points)) return false;
            }
            return true;
        } catch (error) {
            await hangmanMembers.rollBack().catch(() => false);
            log.warning(`Could not save hangman results for server ${serverId}: ${error}`);
            return false;
        }
    }
}
