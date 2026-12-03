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
import model_base from '#models/base.ts';
import {fieldTypeInterface} from '../interfaces/fieldInterface.ts';
import type {fieldInterface} from '../interfaces/fieldInterface.ts';
import type {CourtVote} from './community_court.ts';

const voteFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, minLength: 36, maxLength: 36, pk: true},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
    server: {label: 'Server', type: fieldTypeInterface.string, maxLength: 255},
    user_id: {label: 'User ID', type: fieldTypeInterface.string, maxLength: 255},
    case_id: {label: 'Case ID', type: fieldTypeInterface.uuid, maxLength: 36},
    vote: {label: 'Vote', type: fieldTypeInterface.string, maxLength: 16},
} as const satisfies Record<string, fieldInterface>;

export default class model_community_court_votes extends model_base
{
    table = 'community_court_votes';
    fields: Record<string, fieldInterface> = voteFields;

    async add(server: string, userId: string, caseId: string, vote: CourtVote): Promise<boolean>
    {
        return await this.insert({
            id: uuidV7(),
            server,
            user_id: userId,
            case_id: caseId,
            vote,
            created_by: userId,
        }, {
            columns: ['case_id', 'user_id'],
            doNothing: true,
        }) !== false;
    }

    async counts(caseId: string): Promise<Record<CourtVote, number>>
    {
        this.bind(caseId);
        const result = await this.select(
            'vote, count(*)::int AS count',
            [],
            'case_id = $1',
            '',
            0,
            'vote'
        );
        const counts: Record<CourtVote, number> = {innocent: 0, guilty: 0, abstain: 0};
        for (const row of result.rows) {
            if (row.vote in counts) counts[row.vote as CourtVote] = Number(row.count);
        }
        return counts;
    }
}
