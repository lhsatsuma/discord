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
import log from '#includes/log.ts';

export interface triviaCategoryRecord
{
    id: string;
    short_description: string;
    description: string;
}

export default class model_trivia_categories extends model_base
{
    table = 'games_categorys';

    async listForServer(locale: string, categoryIds: string[]): Promise<triviaCategoryRecord[] | false>
    {
        try {
            const result = categoryIds.length
                ? await this.query(
                    `SELECT categories.id, categories.short_description, categories.description
                     FROM ${this.table} AS categories
                     WHERE categories.locale = $1 AND categories.approved = true AND categories.id = ANY($2::uuid[])
                       AND EXISTS (SELECT 1 FROM trivia_questions AS questions WHERE questions.category = categories.id AND questions.approved = true)
                     ORDER BY categories.description`,
                    [locale, categoryIds]
                )
                : await this.query(
                    `SELECT categories.id, categories.short_description, categories.description
                     FROM ${this.table} AS categories
                     WHERE categories.locale = $1 AND categories.approved = true
                       AND EXISTS (SELECT 1 FROM trivia_questions AS questions WHERE questions.category = categories.id AND questions.approved = true)
                     ORDER BY categories.description`,
                    [locale]
                );

            return result.rows as triviaCategoryRecord[];
        } catch (error) {
            log.warning(`Error loading trivia categories for locale ${locale}: ${error}`);
            return false;
        }
    }
}
