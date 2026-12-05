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

import model_base from '#models/base.ts';
import {fieldTypeInterface} from '../interfaces/fieldInterface.ts';
import type {fieldInterface} from '../interfaces/fieldInterface.ts';

const triviaAlternativeFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, minLength: 36, maxLength: 36, pk: true},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
    question: {label: 'Question', type: fieldTypeInterface.uuid, maxLength: 36},
    description: {label: 'Description', type: fieldTypeInterface.string},
    correct_answer: {label: 'Correct Answer', type: fieldTypeInterface.boolean},
} as const satisfies Record<string, fieldInterface>;

export interface triviaAlternativeRecord
{
    id: string;
    description: string;
    correct_answer: boolean;
}

export default class model_trivia_alternatives extends model_base
{
    table = 'trivia_alternatives';
    fields: Record<string, fieldInterface> = triviaAlternativeFields;

    async getForQuestion(questionId: string): Promise<triviaAlternativeRecord[]>
    {
        this.resetFields();
        const result = await this.select(
            'id, description, correct_answer',
            [],
            `question = ${this.bind(questionId)}`,
            'random()'
        );
        return result.rows as triviaAlternativeRecord[];
    }

    async getForAnswer(questionId: string, answerId: string): Promise<triviaAlternativeRecord | null>
    {
        this.resetFields();
        const result = await this.select(
            'id, description, correct_answer',
            [],
            `question = ${this.bind(questionId)} AND id = ${this.bind(answerId)}`,
            '',
            1
        );
        return result.rows[0] as triviaAlternativeRecord | undefined ?? null;
    }

    async getForProgress(progressId: string, server: string, userId: string, answerId: string): Promise<{progress_id: string; answer_id: string; correct_answer: boolean} | null>
    {
        const result = await this.select(
            'trivia_members.id AS progress_id, trivia_alternatives.id AS answer_id, trivia_alternatives.correct_answer',
            [{type: 'INNER JOIN', table: 'trivia_members', on: ['trivia_members.question = trivia_alternatives.question']}],
            `trivia_members.id = ${this.bind(progressId)}
             AND trivia_members.server = ${this.bind(server)}
             AND trivia_members.user_id = ${this.bind(userId)}
             AND trivia_members.answer IS NULL AND trivia_members.answered = false
             AND trivia_alternatives.id = ${this.bind(answerId)}`,
            '',
            1
        );
        return result.rows[0] as {progress_id: string; answer_id: string; correct_answer: boolean} | undefined ?? null;
    }
}
