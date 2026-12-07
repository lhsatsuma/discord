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
import {fieldTypeInterface} from '#interfaces/fieldInterface.ts';
import type {fieldInterface} from '#interfaces/fieldInterface.ts';
import type {CourtEvidence, CourtEvidenceInput} from '#models/community_court.ts';

const evidenceFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, minLength: 36, maxLength: 36, pk: true},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
    server: {label: 'Server', type: fieldTypeInterface.string, maxLength: 255},
    user_id: {label: 'User ID', type: fieldTypeInterface.string, maxLength: 255},
    case_id: {label: 'Case ID', type: fieldTypeInterface.uuid, maxLength: 36},
    kind: {label: 'Kind', type: fieldTypeInterface.string, maxLength: 16},
    content: {label: 'Content', type: fieldTypeInterface.text},
} as const satisfies Record<string, fieldInterface>;

export default class model_community_court_evidences extends model_base
{
    table = 'community_court_evidences';
    fields: Record<string, fieldInterface> = evidenceFields;

    async add(server: string, userId: string, caseId: string, item: CourtEvidenceInput): Promise<boolean>
    {
        return await this.save({
            server,
            user_id: userId,
            case_id: caseId,
            kind: item.kind,
            content: item.content,
            created_by: userId,
        }) !== false;
    }

    async listForCase(caseId: string): Promise<CourtEvidence[]>
    {
        this.bind(caseId);
        const result = await this.select(
            'kind, content, user_id AS added_by, created_at AS added_at',
            [],
            'case_id = $1',
            'created_at, id'
        );
        return result.rows as CourtEvidence[];
    }

    async listForCases(caseIds: string[]): Promise<Map<string, CourtEvidence[]>>
    {
        if (!caseIds.length) return new Map();
        this.bind(caseIds);
        const result = await this.select(
            'case_id, kind, content, user_id AS added_by, created_at AS added_at',
            [],
            'case_id = ANY($1::uuid[])',
            'case_id, created_at, id'
        );
        const evidenceByCase = new Map<string, CourtEvidence[]>();
        for (const row of result.rows as Array<{case_id: string} & CourtEvidence>) {
            const evidence = evidenceByCase.get(row.case_id) ?? [];
            const {case_id, ...item} = row;
            evidence.push(item);
            evidenceByCase.set(case_id, evidence);
        }
        return evidenceByCase;
    }

    async countForCase(caseId: string): Promise<{text_link_count: number; image_count: number}>
    {
        this.bind(caseId);
        const result = await this.select(
            `count(*) FILTER (WHERE kind IN ('text', 'link'))::int AS text_link_count,
             count(*) FILTER (WHERE kind = 'image')::int AS image_count`,
            [],
            'case_id = $1'
        );
        return {
            text_link_count: Number(result.rows[0]?.text_link_count ?? 0),
            image_count: Number(result.rows[0]?.image_count ?? 0),
        };
    }
}
