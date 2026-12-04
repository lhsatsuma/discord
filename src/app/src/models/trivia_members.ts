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
import log from '#includes/log.ts';
import model_base from '#models/base.ts';
import model_server_members from '#models/server_members.ts';
import {TRIVIA_QUESTION_TIMER_SECONDS} from '#includes/triviaConfig.ts';
import model_game_rankings from '#models/game_rankings.ts';
import model_trivia_questions from '#models/trivia_questions.ts';
import model_trivia_alternatives from '#models/trivia_alternatives.ts';
import {fieldTypeInterface} from '../interfaces/fieldInterface.ts';
import type {fieldInterface} from '../interfaces/fieldInterface.ts';

import type {triviaAlternativeRecord} from '#models/trivia_alternatives.ts';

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

const triviaMemberFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, minLength: 36, maxLength: 36, pk: true},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
    question: {label: 'Question', type: fieldTypeInterface.uuid, maxLength: 36},
    answer: {label: 'Answer', type: fieldTypeInterface.uuid, maxLength: 36},
    server: {label: 'Server', type: fieldTypeInterface.string, maxLength: 255},
    user_id: {label: 'User ID', type: fieldTypeInterface.string, maxLength: 255},
    correct_answer: {label: 'Correct Answer', type: fieldTypeInterface.boolean},
    answered: {label: 'Answered', type: fieldTypeInterface.boolean},
    seconds_spent: {label: 'Seconds Spent', type: fieldTypeInterface.number},
    points: {label: 'Points', type: fieldTypeInterface.number},
} as const satisfies Record<string, fieldInterface>;

export default class model_trivia_members extends model_base
{
    table = 'trivia_members';
    fields: Record<string, fieldInterface> = triviaMemberFields;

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
            const memberSaved = await serverMembers.upsertMember(
                fields.server,
                fields.user_id,
                fields.username
            );
            if (!memberSaved) throw new Error('Could not save trivia player as a server member.');
            if (!await this.beginTransaction()) return false;
            await this.query(
                'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
                [`trivia:${fields.server}:${fields.user_id}`]
            );

            const usageResult = await this.select(
                `COUNT(*) FILTER (WHERE answered = true AND created_at >= CURRENT_DATE)::int AS daily_count,
                 COUNT(*) FILTER (
                    WHERE answer IS NULL
                      AND answered = false
                      AND created_at >= CURRENT_TIMESTAMP - INTERVAL '${TRIVIA_QUESTION_TIMER_SECONDS} seconds'
                 )::int AS active_count`,
                [],
                `server = ${this.bind(fields.server)} AND user_id = ${this.bind(fields.user_id)}`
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

            const availableDifficulties = await new model_trivia_questions().getAvailableDifficulties(fields.locale, fields.categoryIds);
            if (availableDifficulties === false) throw new Error('Could not load available Trivia difficulties.');

            if (availableDifficulties.length && !availableDifficulties.includes(fields.difficulty)) {
                await this.commit();
                return {status: 'difficulty_unavailable', availableDifficulties};
            }

            const selected = await new model_trivia_questions().getRandomQuestion(fields.locale, fields.difficulty, fields.categoryIds);
            if (selected === false) throw new Error('Could not choose a Trivia question.');

            if (!selected) {
                await this.commit();
                return {status: 'no_questions'};
            }

            const progressId = uuidV7();
            const progressSaved = await this.save({
                id: progressId,
                created_by: 'SYSTEM',
                question: selected.id,
                answer: null,
                server: fields.server,
                user_id: fields.user_id,
                correct_answer: false,
                answered: false,
                seconds_spent: null,
                points: 0,
            }, {forceInsert: true});
            if (!progressSaved) throw new Error(`Could not save Trivia progress for ${fields.user_id}.`);

            const alternatives = await new model_trivia_alternatives().getForQuestion(selected.id);
            if (!alternatives.length) {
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
                    alternatives,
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
            const progressResult = await this.select(
                'id, question',
                [],
                `id = ${this.bind(fields.progressId)} AND server = ${this.bind(fields.server)}
                 AND user_id = ${this.bind(fields.userId)} AND answer IS NULL AND answered = false`,
                '',
                1
            );
            const progress = progressResult.rows[0] as {id: string; question: string} | undefined;
            if (!progress) return false;

            const alternative = await new model_trivia_alternatives().getForAnswer(progress.question, fields.answerId);
            if (!alternative) return false;

            const saved = await this.save(
                {
                    id: progress.id,
                    answer: alternative.id,
                    correct_answer: alternative.correct_answer,
                    answered: true,
                    seconds_spent: fields.secondsSpent,
                    points: fields.points,
                },
                {where: {sql: 'answer IS NULL AND answered = false', values: []}}
            );
            if (!saved) return false;

            if (!await new model_game_rankings().addPoints(fields.server, fields.userId, Number(fields.points))) return false;

            return {
                correct: Boolean(alternative.correct_answer),
                points: Number(fields.points),
            };
        } catch (error) {
            log.warning(`Error saving trivia answer for ${fields.server}/${fields.userId}: ${error}`);
            return false;
        }
    }

    async expireQuestion(fields: {progressId: string; server: string; userId: string}): Promise<boolean | false>
    {
        try {
            const selected = await this.select(
                'id',
                [],
                `id = ${this.bind(fields.progressId)} AND server = ${this.bind(fields.server)} AND user_id = ${this.bind(fields.userId)}`,
                '',
                1
            );
            const progress = selected.rows[0] as {id: string} | undefined;
            if (!progress) return false;
            const saved = await this.save(
                {id: progress.id, answered: true, correct_answer: false, points: 0},
                {where: {sql: 'answer IS NULL AND answered = false', values: []}}
            );
            return saved !== false;
        } catch (error) {
            log.warning(`Error expiring trivia question for ${fields.server}/${fields.userId}: ${error}`);
            return false;
        }
    }

}
