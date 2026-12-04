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
import {fieldTypeInterface} from '../interfaces/fieldInterface.ts';
import type {fieldInterface} from '../interfaces/fieldInterface.ts';

const triviaQuestionFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, minLength: 36, maxLength: 36, pk: true},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
    approved: {label: 'Approved', type: fieldTypeInterface.boolean},
    category: {label: 'Category', type: fieldTypeInterface.uuid, maxLength: 36},
    question: {label: 'Question', type: fieldTypeInterface.text},
    explanation: {label: 'Explanation', type: fieldTypeInterface.text},
    difficulty: {label: 'Difficulty', type: fieldTypeInterface.number},
} as const satisfies Record<string, fieldInterface>;

export interface triviaQuestionCandidate
{
    id: string;
    question: string;
    explanation: string | null;
    category: string;
    category_name: string;
    difficulty: number;
}

export default class model_trivia_questions extends model_base
{
    table = 'trivia_questions';
    fields: Record<string, fieldInterface> = triviaQuestionFields;

    async getAvailableDifficulties(locale: string, categoryIds: string[]): Promise<number[] | false>
    {
        try {
            const result = await this.select(
                `DISTINCT ${this.table}.difficulty::int AS difficulty`,
                [{type: 'INNER JOIN', table: 'games_categorys AS category', on: [`category.id = ${this.table}.category`]}],
                `category.locale = ${this.bind(locale)} AND category.approved = true
                 AND ${this.table}.approved = true AND ${this.table}.category = ANY(${this.bind(categoryIds)}::uuid[])`,
                'difficulty'
            );
            return result.rows.map((row: {difficulty: number | string}) => Number(row.difficulty));
        } catch (error) {
            log.warning(`Could not list Trivia difficulties for ${locale}: ${error}`);
            return false;
        }
    }

    async getRandomQuestion(locale: string, difficulty: number, categoryIds: string[]): Promise<triviaQuestionCandidate | null | false>
    {
        try {
            const result = await this.select(
                `${this.table}.id, ${this.table}.question, ${this.table}.explanation, ${this.table}.category,
                 ${this.table}.difficulty, category.description AS category_name`,
                [{type: 'INNER JOIN', table: 'games_categorys AS category', on: [`category.id = ${this.table}.category`]}],
                `category.locale = ${this.bind(locale)} AND category.approved = true AND ${this.table}.approved = true
                 AND ${this.table}.difficulty = ${this.bind(difficulty)}
                 AND ${this.table}.category = ANY(${this.bind(categoryIds)}::uuid[])`,
                'random()',
                1
            );
            const row = result.rows[0] as triviaQuestionCandidate | undefined;
            return row ? {...row, difficulty: Number(row.difficulty)} : null;
        } catch (error) {
            log.warning(`Could not choose a Trivia question for ${locale} difficulty ${difficulty}: ${error}`);
            return false;
        }
    }
}
