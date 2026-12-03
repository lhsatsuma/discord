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
import model_server_members from '#models/server_members.ts';
import model_community_court_case_participants from '#models/community_court_case_participants.ts';
import model_community_court_evidences from '#models/community_court_evidences.ts';
import {fieldTypeInterface} from '../interfaces/fieldInterface.ts';
import type {fieldInterface} from '../interfaces/fieldInterface.ts';

export type CourtStatus = 'awaiting_accusation' | 'awaiting_defense' | 'voting' | 'closed' | 'cancelled' | 'declined';
export type CourtVote = 'innocent' | 'guilty' | 'abstain';
export type CourtVerdict = CourtVote | 'tie';
export type CourtEvidenceKind = 'text' | 'link' | 'image';
export type CourtEvidenceInput = {kind: CourtEvidenceKind; content: string};
export type CourtEvidence = CourtEvidenceInput & {added_by: string; added_at: string};

export type CourtCase = {
    id: string;
    case_number: number;
    server: string;
    accuser_id: string;
    accused_id: string;
    accusation: string;
    accusation_arguments: string | null;
    defense: string | null;
    evidence: CourtEvidence[];
    status: CourtStatus;
    verdict: string | null;
    closure_note: string | null;
    channel_id: string | null;
    message_id: string | null;
    voting_ends_at: Date | null;
    created_at: Date;
};

const courtCaseFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, minLength: 36, maxLength: 36, pk: true},
    case_number: {label: 'Case Number', type: fieldTypeInterface.number},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
    server: {label: 'Server', type: fieldTypeInterface.string, minLength: 1, maxLength: 255},
    accusation: {label: 'Accusation', type: fieldTypeInterface.string, maxLength: 1000},
    accusation_arguments: {label: 'Accusation Arguments', type: fieldTypeInterface.text},
    defense: {label: 'Defense', type: fieldTypeInterface.text},
    status: {label: 'Status', type: fieldTypeInterface.string, maxLength: 24},
    verdict: {label: 'Verdict', type: fieldTypeInterface.string, maxLength: 16},
    closure_note: {label: 'Closure Note', type: fieldTypeInterface.text},
    channel_id: {label: 'Channel ID', type: fieldTypeInterface.string, maxLength: 255},
    message_id: {label: 'Message ID', type: fieldTypeInterface.string, maxLength: 255},
    voting_ends_at: {label: 'Voting Ends At', type: fieldTypeInterface.datetime},
    closed_at: {label: 'Closed At', type: fieldTypeInterface.datetime},
} as const satisfies Record<string, fieldInterface>;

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

const reportFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, minLength: 36, maxLength: 36, pk: true},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
    server: {label: 'Server', type: fieldTypeInterface.string, maxLength: 255},
    user_id: {label: 'User ID', type: fieldTypeInterface.string, maxLength: 255},
    case_id: {label: 'Case ID', type: fieldTypeInterface.uuid, maxLength: 36},
    reason: {label: 'Reason', type: fieldTypeInterface.string, maxLength: 1000},
} as const satisfies Record<string, fieldInterface>;

export default class model_community_court extends model_base
{
    table = 'community_court_cases';
    fields: Record<string, fieldInterface> = courtCaseFields;

    private selectCases(where: string, values: unknown[] = [], orderBy = '', limit = 0)
    {
        return this.selectFrom(
            'community_court_cases c',
            courtCaseFields,
            'c.*',
            where,
            values,
            orderBy,
            limit
        );
    }

    async open(server: string, accuserId: string, accuserName: string, accusedId: string, accusedName: string, accusation: string): Promise<CourtCase>
    {
        try {
            if (!await new model_server_members().upsertMember(server, accuserId, accuserName)) {
                throw new Error('Could not save court accuser as a server member.');
            }
            if (!await new model_server_members().upsertMember(server, accusedId, accusedName)) {
                throw new Error('Could not save court accused as a server member.');
            }
            if (!await this.beginTransaction()) throw new Error('Could not begin court case transaction.');

            const id = uuidV7();
            const inserted = await this.insert({
                id,
                server,
                accusation: accusation.trim(),
                created_by: accuserId,
            });
            if (!inserted) throw new Error('Could not create court case.');

            const participants = new model_community_court_case_participants();
            for (const [userId, role] of [[accuserId, 'accuser'], [accusedId, 'accused']] as const) {
                const participant = await participants.withTransactionFrom(this, () => participants.add(server, userId, id, role));
                if (!participant) throw new Error('Could not save court case participant.');
            }

            if (!await this.commit()) throw new Error('Could not commit court case transaction.');
            const created = await this.getById(id);
            if (!created) throw new Error('Could not load the new court case.');
            return created;
        } catch (error) {
            await this.rollBack().catch(() => false);
            throw error;
        }
    }

    async get(server: string, caseNumber: number): Promise<CourtCase | null>
    {
        const result = await this.selectCases('c.server = $1 AND c.case_number = $2', [server, caseNumber], '', 1);
        return result.rows[0] ? this.parseCase(result.rows[0]) : null;
    }

    async getById(id: string): Promise<CourtCase | null>
    {
        const result = await this.selectCases('c.id = $1', [id], '', 1);
        return result.rows[0] ? this.parseCase(result.rows[0]) : null;
    }

    async saveMessage(id: string, channelId: string, messageId: string): Promise<void>
    {
        await this.updateWhere(
            {id, channel_id: channelId, message_id: messageId},
            'id = $1',
            [id]
        );
    }

    async addAccusation(caseId: string, userId: string, argumentsText: string, evidenceItems: CourtEvidenceInput[]): Promise<CourtCase | null>
    {
        try {
            if (!await this.beginTransaction()) throw new Error('Could not begin accusation transaction.');
            const caseResult = await this.selectFrom(
                'community_court_cases c',
                courtCaseFields,
                'c.server, c.accusation_arguments, c.status',
                `c.id = $1 AND c.status IN ('awaiting_accusation', 'awaiting_defense') AND c.defense IS NULL
                 FOR UPDATE OF c`,
                [caseId]
            );
            const participants = new model_community_court_case_participants();
            const isAccuser = caseResult.rows[0]
                ? await participants.withTransactionFrom(this, () => participants.hasRole(caseId, userId, 'accuser'))
                : false;
            if (!caseResult.rows[0] || !isAccuser) {
                await this.rollBack();
                return null;
            }

            const evidences = new model_community_court_evidences();
            const evidenceCounts = await evidences.withTransactionFrom(this, () => evidences.countForCase(caseId));
            const textLinkCount = evidenceItems.filter(item => item.kind === 'text' || item.kind === 'link').length;
            const imageCount = evidenceItems.filter(item => item.kind === 'image').length;
            if (
                evidenceCounts.text_link_count + textLinkCount > 2
                || evidenceCounts.image_count + imageCount > 2
            ) {
                await this.rollBack();
                return null;
            }

            const previousArguments = String(caseResult.rows[0].accusation_arguments ?? '').trim();
            const combinedArguments = previousArguments
                ? `${previousArguments}\n\n${argumentsText.trim()}`
                : argumentsText.trim();
            const updated = await this.updateFrom('community_court_cases', courtCaseFields,
                {
                    id: caseId,
                    accusation_arguments: combinedArguments,
                    status: caseResult.rows[0].status === 'awaiting_accusation' ? 'awaiting_defense' : caseResult.rows[0].status,
                },
                'id = $1',
                [caseId]
            );
            if (!updated) throw new Error('Could not update accusation arguments.');

            for (const item of evidenceItems) {
                const inserted = await evidences.withTransactionFrom(this, () => evidences.add(caseResult.rows[0].server, userId, caseId, item));
                if (!inserted) throw new Error('Could not insert court evidence.');
            }
            await this.commit();
            return this.getById(caseId);
        } catch (error) {
            await this.rollBack().catch(() => false);
            throw error;
        }
    }

    async addDefense(caseId: string, userId: string, statement: string, voteHours: number): Promise<CourtCase | null>
    {
        const isAccused = await new model_community_court_case_participants().hasRole(caseId, userId, 'accused');
        if (!isAccused) return null;
        const updated = await this.updateFrom(
            'community_court_cases',
            courtCaseFields,
            {
                id: caseId,
                defense: statement.trim(),
                status: 'voting',
                voting_ends_at: new Date(Date.now() + voteHours * 60 * 60 * 1000),
            },
            `id = $1 AND status = 'awaiting_defense' AND defense IS NULL AND accusation_arguments IS NOT NULL`,
            [caseId]
        );
        return updated ? this.getById(caseId) : null;
    }

    async decline(caseId: string, userId: string): Promise<boolean>
    {
        const isAccused = await new model_community_court_case_participants().hasRole(caseId, userId, 'accused');
        if (!isAccused) return false;
        const result = await this.updateFrom(
            'community_court_cases',
            courtCaseFields,
            {id: caseId, status: 'declined', closed_at: new Date()},
            `id = $1 AND status IN ('awaiting_accusation', 'awaiting_defense')`,
            [caseId]
        );
        return result !== false;
    }

    async vote(courtCase: CourtCase, userId: string, username: string, vote: CourtVote): Promise<boolean>
    {
        try {
            if (!await new model_server_members().upsertMember(courtCase.server, userId, username)) return false;
            if (!await this.beginTransaction()) return false;
            const activeCase = await this.selectFrom(
                'community_court_cases',
                courtCaseFields,
                'id',
                `id = $1 AND server = $2 AND status = 'voting' AND voting_ends_at > CURRENT_TIMESTAMP FOR UPDATE`,
                [courtCase.id, courtCase.server]
            );
            if (!activeCase.rowCount) {
                await this.rollBack();
                return false;
            }
            const participants = new model_community_court_case_participants();
            const isParticipant = await participants.withTransactionFrom(this, () => participants.hasParticipant(courtCase.id, userId));
            if (isParticipant) {
                await this.rollBack();
                return false;
            }
            const inserted = await this.withTable('community_court_votes', voteFields, () => this.insert({
                id: uuidV7(),
                server: courtCase.server,
                user_id: userId,
                case_id: courtCase.id,
                vote,
                created_by: userId,
            }, {
                columns: ['case_id', 'user_id'],
                doNothing: true,
            }));
            if (!inserted) {
                await this.rollBack();
                return false;
            }
            return await this.commit();
        } catch (error) {
            await this.rollBack().catch(() => false);
            throw error;
        }
    }

    async counts(caseId: string): Promise<Record<CourtVote, number>>
    {
        const result = await this.selectFrom(
            'community_court_votes',
            voteFields,
            'vote, count(*)::int AS count',
            'case_id = $1',
            [caseId],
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

    async isParticipant(caseId: string, userId: string): Promise<boolean>
    {
        return new model_community_court_case_participants().hasParticipant(caseId, userId);
    }

    async report(courtCase: CourtCase, userId: string, username: string, reason: string): Promise<boolean>
    {
        if (!await new model_server_members().upsertMember(courtCase.server, userId, username)) return false;
        const result = await this.withTable('community_court_reports', reportFields, () => this.insert({
            id: uuidV7(),
            server: courtCase.server,
            user_id: userId,
            case_id: courtCase.id,
            reason: reason.trim(),
            created_by: userId,
        }, {
            columns: ['case_id', 'user_id'],
            doNothing: true,
        }));
        return result !== false;
    }

    async hasReported(caseId: string, userId: string): Promise<boolean>
    {
        const result = await this.selectFrom(
            'community_court_reports',
            reportFields,
            '1',
            'case_id = $1 AND user_id = $2',
            [caseId, userId],
            '',
            1
        );
        return result.rowCount === 1;
    }

    async abortVoting(caseId: string): Promise<void>
    {
        await this.updateFrom(
            'community_court_cases',
            courtCaseFields,
            {id: caseId, status: 'awaiting_defense', voting_ends_at: null},
            "id = $1 AND status = 'voting' AND message_id IS NULL",
            [caseId]
        );
    }

    async cancel(caseId: string, status: 'closed' | 'cancelled' | 'declined', verdict: string | null = null, note: string | null = null): Promise<boolean>
    {
        const result = await this.updateFrom(
            'community_court_cases',
            courtCaseFields,
            {id: caseId, status, verdict, closure_note: note, closed_at: new Date()},
            "id = $1 AND status IN ('awaiting_accusation', 'awaiting_defense', 'voting')",
            [caseId]
        );
        return result !== false;
    }

    async closeWithCurrentVotes(caseId: string, note: string | null): Promise<CourtCase | null>
    {
        try {
            if (!await this.beginTransaction()) return null;
            const activeCase = await this.selectFrom(
                'community_court_cases',
                courtCaseFields,
                'id',
                "id = $1 AND status = 'voting' FOR UPDATE",
                [caseId]
            );
            if (!activeCase.rowCount) {
                await this.rollBack();
                return null;
            }

            const result = await this.selectFrom(
                'community_court_votes',
                voteFields,
                'vote, count(*)::int AS count',
                'case_id = $1',
                [caseId],
                '',
                0,
                'vote'
            );
            const counts: Record<CourtVote, number> = {innocent: 0, guilty: 0, abstain: 0};
            for (const row of result.rows) {
                if (row.vote in counts) counts[row.vote as CourtVote] = Number(row.count);
            }
            const verdict: CourtVerdict = counts.innocent > counts.guilty
                ? 'innocent'
                : counts.guilty > counts.innocent
                    ? 'guilty'
                    : 'tie';

            const updated = await this.updateFrom(
                'community_court_cases',
                courtCaseFields,
                {id: caseId, status: 'closed', verdict, closure_note: note, closed_at: new Date()},
                'id = $1',
                [caseId]
            );
            if (!updated) throw new Error('Could not close the court case.');
            await this.commit();
            return this.getById(caseId);
        } catch (error) {
            await this.rollBack().catch(() => false);
            throw error;
        }
    }

    async dueCases(): Promise<CourtCase[]>
    {
        const result = await this.selectCases(
            "c.status = 'voting' AND c.voting_ends_at <= CURRENT_TIMESTAMP",
            [],
            'c.voting_ends_at',
            100
        );
        return Promise.all(result.rows.map((row: Record<string, unknown>) => this.parseCase(row)));
    }

    async finishVoting(caseId: string, verdict: string): Promise<boolean>
    {
        const result = await this.updateFrom(
            'community_court_cases',
            courtCaseFields,
            {id: caseId, status: 'closed', verdict, closed_at: new Date()},
            "id = $1 AND status = 'voting' AND voting_ends_at <= CURRENT_TIMESTAMP",
            [caseId]
        );
        return result !== false;
    }

    async setMessage(caseId: string, channelId: string, messageId: string): Promise<void>
    {
        await this.saveMessage(caseId, channelId, messageId);
    }

    async history(server: string): Promise<CourtCase[]>
    {
        const result = await this.selectCases(
            "c.server = $1 AND c.status IN ('closed', 'cancelled', 'declined')",
            [server],
            'c.closed_at DESC NULLS LAST',
            10
        );
        return Promise.all(result.rows.map((row: Record<string, unknown>) => this.parseCase(row)));
    }

    private async parseCase(row: Record<string, any>): Promise<CourtCase>
    {
        const [participants, evidence] = await Promise.all([
            new model_community_court_case_participants().listForCase(row.id),
            new model_community_court_evidences().listForCase(row.id),
        ]);
        const accuser = participants.find(participant => participant.role === 'accuser');
        const accused = participants.find(participant => participant.role === 'accused');
        return {
            ...row,
            case_number: Number(row.case_number),
            accuser_id: accuser?.user_id ?? '',
            accused_id: accused?.user_id ?? '',
            evidence,
        } as CourtCase;
    }
}
