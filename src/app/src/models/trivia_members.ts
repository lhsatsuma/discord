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

import {v7 as uuidV7} from 'uuid';
import redisCache from '#includes/cache/redis_cache.ts';
import config from '#includes/config.ts';
import log from '#includes/log.ts';
import model_base from '#models/base.ts';
import model_server_members from '#models/server_members.ts';
import {TRIVIA_QUESTION_TIMER_SECONDS} from '#includes/triviaConfig.ts';

export interface triviaAlternativeRecord
{
    id: string;
    description: string;
    correct_answer: boolean;
}

export interface triviaQuestionRecord
{
    progress_id: string;
    question_id: string;
    question: string;
    explanation: string | null;
    category: string;
    difficulty: number;
    alternatives: triviaAlternativeRecord[];
}

export type triviaStartResult =
    | {status: 'started'; question: triviaQuestionRecord}
    | {status: 'daily_limit'}
    | {status: 'active_question'}
    | {status: 'difficulty_unavailable'; availableDifficulties: number[]}
    | {status: 'no_questions'}
    | false;

export interface triviaAnswerResult
{
    correct: boolean;
    points: number;
}

export interface triviaRankRecord
{
    user_id: string;
    username: string;
    points: number;
}

export default class model_trivia_members extends model_base
{
    table = 'trivia_members';
    private static readonly RANK_CACHE_TTL_SECONDS = 60;

    private rankCacheKey(serverId: string): string
    {
        return `discord-bot:trivia-rank:v1:${config.DISCORD_BOT_ID}:${serverId}`;
    }

    async getTopRank(serverId: string, limit = 10): Promise<triviaRankRecord[] | false>
    {
        const key = this.rankCacheKey(serverId);
        return redisCache.getOrSet(key, model_trivia_members.RANK_CACHE_TTL_SECONDS, async () => {
            try {
                const result = await this.query(
                    `SELECT member.user_id,
                            SUM(member.points)::numeric AS points
                     FROM ${this.table} AS member
                     WHERE member.server = $1 AND member.answered = true
                     GROUP BY member.user_id
                     HAVING SUM(member.points) > 0
                     ORDER BY SUM(member.points) DESC, member.user_id ASC`,
                    [serverId]
                );

                const scores = result.rows as Array<{user_id: string; points: string | number}>;
                const usernames = await new model_server_members().getUsernamesByIds(serverId, scores.map(row => row.user_id));
                return scores
                    .map(row => ({user_id: row.user_id, username: usernames[row.user_id] ?? row.user_id, points: Number(row.points)}))
                    .sort((left, right) => right.points - left.points || left.username.localeCompare(right.username) || left.user_id.localeCompare(right.user_id))
                    .slice(0, limit);
            } catch (error) {
                log.warning(`Error loading trivia leaderboard for server ${serverId}: ${error}`);
                return false;
            }
        });
    }

    async startQuestion(fields: {
        server: string;
        user_id: string;
        username: string;
        locale: string;
        difficulty: number;
        categoryIds: string[];
        dailyLimit: number;
    }): Promise<triviaStartResult>
    {
        try {
            const serverMembers = new model_server_members();
            const memberSaved = await serverMembers.insert({
                server: fields.server,
                user_id: fields.user_id,
                username: fields.username.slice(0, 255),
                created_by: fields.user_id,
            }, {
                columns: ['server', 'user_id'],
                updateColumns: ['username'],
            });
            if (!memberSaved) throw new Error('Could not save trivia player as a server member.');
            if (!await this.beginTransaction()) return false;
            await this.query(
                'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
                [`trivia:${fields.server}:${fields.user_id}`]
            );

            const usageResult = await this.query(
                `SELECT
                    COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE)::int AS daily_count,
                    COUNT(*) FILTER (
                        WHERE answer IS NULL
                          AND answered = false
                          AND created_at >= CURRENT_TIMESTAMP - INTERVAL '${TRIVIA_QUESTION_TIMER_SECONDS} seconds'
                    )::int AS active_count
                 FROM ${this.table}
                 WHERE server = $1 AND user_id = $2`,
                [fields.server, fields.user_id]
            );
            const usage = usageResult.rows[0] as {daily_count: number; active_count: number};

            if (usage.daily_count >= fields.dailyLimit) {
                await this.commit();
                return {status: 'daily_limit'};
            }
            if (usage.active_count > 0) {
                await this.commit();
                return {status: 'active_question'};
            }

            const freshDifficulties = await this.query(
                `SELECT q.difficulty::int AS difficulty
                 FROM trivia_questions AS q
                 INNER JOIN games_categorys AS c ON c.id = q.category
                 WHERE c.locale = $1 AND c.approved = true AND q.approved = true
                   AND q.category = ANY($2::uuid[])
                   AND NOT EXISTS (
                       SELECT 1
                       FROM ${this.table} AS member
                       WHERE member.server = $3
                         AND member.user_id = $4
                         AND member.question = q.id
                         AND member.answered = true
                   )
                 GROUP BY q.difficulty
                 ORDER BY q.difficulty`,
                [fields.locale, fields.categoryIds, fields.server, fields.user_id]
            );
            const availableDifficulties = freshDifficulties.rows.map(row => Number(row.difficulty));

            if (availableDifficulties.length && !availableDifficulties.includes(fields.difficulty)) {
                await this.commit();
                return {status: 'difficulty_unavailable', availableDifficulties};
            }

            const questionResult = availableDifficulties.length
                ? await this.query(
                    `SELECT q.id, q.question, q.explanation, q.category, q.difficulty, c.description AS category_name
                     FROM trivia_questions AS q
                     INNER JOIN games_categorys AS c ON c.id = q.category
                     WHERE c.locale = $1 AND c.approved = true AND q.approved = true
                       AND q.difficulty = $2
                       AND q.category = ANY($3::uuid[])
                       AND NOT EXISTS (
                           SELECT 1
                           FROM ${this.table} AS member
                           WHERE member.server = $4
                             AND member.user_id = $5
                             AND member.question = q.id
                             AND member.answered = true
                       )
                     ORDER BY random()
                     LIMIT 1`,
                    [fields.locale, fields.difficulty, fields.categoryIds, fields.server, fields.user_id]
                )
                : await this.query(
                    `SELECT q.id, q.question, q.explanation, q.category, q.difficulty, c.description AS category_name
                     FROM trivia_questions AS q
                     INNER JOIN games_categorys AS c ON c.id = q.category
                     WHERE c.locale = $1 AND c.approved = true AND q.approved = true AND q.difficulty = $2 AND q.category = ANY($3::uuid[])
                     ORDER BY random()
                     LIMIT 1`,
                    [fields.locale, fields.difficulty, fields.categoryIds]
                );
            const selected = questionResult.rows[0] as {
                id: string;
                question: string;
                explanation: string | null;
                category: string;
                category_name: string;
                difficulty: number;
            } | undefined;

            if (!selected) {
                await this.commit();
                return {status: 'no_questions'};
            }

            const progressId = uuidV7();
            await this.query(
                `INSERT INTO ${this.table}
                    (id, created_at, updated_at, created_by, question, answer, server, user_id, correct_answer, answered, seconds_spent, points)
                 VALUES ($1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'SYSTEM', $2, NULL, $3, $4, false, false, NULL, 0)`,
                [progressId, selected.id, fields.server, fields.user_id]
            );

            const alternativesResult = await this.query(
                `SELECT id, description, correct_answer
                 FROM trivia_alternatives
                 WHERE question = $1
                 ORDER BY random()`,
                [selected.id]
            );
            if (!alternativesResult.rowCount) {
                throw new Error(`Trivia question ${selected.id} has no alternatives.`);
            }

            await this.commit();
            return {
                status: 'started',
                question: {
                    progress_id: progressId,
                    question_id: selected.id,
                    question: selected.question,
                    explanation: selected.explanation,
                    category: selected.category_name,
                    difficulty: Number(selected.difficulty),
                    alternatives: alternativesResult.rows as triviaAlternativeRecord[],
                }
            };
        } catch (error) {
            await this.rollBack().catch(rollbackError => log.warning(`Could not roll back trivia question transaction: ${rollbackError}`));
            log.warning(`Error starting trivia question for ${fields.server}/${fields.user_id}: ${error}`);
            return false;
        }
    }

    async saveAnswer(fields: {
        progressId: string;
        server: string;
        userId: string;
        answerId: string;
        secondsSpent: number;
        points: number;
    }): Promise<triviaAnswerResult | false>
    {
        try {
            const result = await this.query(
                `UPDATE ${this.table} AS member
                 SET answer = alternative.id,
                     correct_answer = alternative.correct_answer,
                     answered = true,
                     seconds_spent = $5,
                     points = $6,
                     updated_at = CURRENT_TIMESTAMP
                 FROM trivia_alternatives AS alternative
                 WHERE member.id = $1
                   AND member.server = $2
                   AND member.user_id = $3
                   AND member.answer IS NULL
                   AND alternative.id = $4
                   AND alternative.question = member.question
                 RETURNING member.correct_answer, member.points`,
                [fields.progressId, fields.server, fields.userId, fields.answerId, fields.secondsSpent, fields.points]
            );
            if (!result.rowCount) return false;

            await redisCache.delete(this.rankCacheKey(fields.server));

            return {
                correct: Boolean(result.rows[0].correct_answer),
                points: Number(result.rows[0].points),
            };
        } catch (error) {
            log.warning(`Error saving trivia answer for ${fields.server}/${fields.userId}: ${error}`);
            return false;
        }
    }

    async expireQuestion(fields: {progressId: string; server: string; userId: string}): Promise<boolean | false>
    {
        try {
            const result = await this.query(
                `UPDATE ${this.table}
                 SET answered = true,
                     correct_answer = false,
                     points = 0,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1 AND server = $2 AND user_id = $3
                   AND answer IS NULL AND answered = false`,
                [fields.progressId, fields.server, fields.userId]
            );
            return result.rowCount === 1;
        } catch (error) {
            log.warning(`Error expiring trivia question for ${fields.server}/${fields.userId}: ${error}`);
            return false;
        }
    }

}
