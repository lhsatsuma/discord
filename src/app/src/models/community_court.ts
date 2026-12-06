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
import model_community_court_votes from '#models/community_court_votes.ts';
import model_community_court_reports from '#models/community_court_reports.ts';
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

export default class model_community_court extends model_base
{
    table = 'community_court_cases';
    fields: Record<string, fieldInterface> = courtCaseFields;

    private selectCases(where: string, values: unknown[] = [], orderBy = '', limit = 0)
    {
        values.forEach(value => this.bind(value));
        return this.select('*', [], where, orderBy, limit);
    }

    async open(
        server: string,
        accuserId: string,
        accuserName: string,
        accusedId: string,
        accusedName: string,
        accusation: string,
        evidenceItems: CourtEvidenceInput[] = []
    ): Promise<CourtCase>
    {
        let caseId: string | null = null;
        let setupComplete = false;
        try {
            if (!await new model_server_members().upsertMember(server, accuserId, accuserName)) {
                throw new Error('Could not save court accuser as a server member.');
            }
            if (!await new model_server_members().upsertMember(server, accusedId, accusedName)) {
                throw new Error('Could not save court accused as a server member.');
            }
            const id = uuidV7();
            caseId = id;
            const inserted = await this.save({
                id,
                server,
                accusation: accusation.trim(),
                status: 'awaiting_defense',
                created_by: accuserId,
            }, {forceInsert: true});
            if (!inserted) throw new Error('Could not create court case.');

            const participants = new model_community_court_case_participants();
            for (const [userId, role] of [[accuserId, 'accuser'], [accusedId, 'accused']] as const) {
                const participant = await participants.add(server, userId, id, role);
                if (!participant) throw new Error('Could not save court case participant.');
            }
            const evidences = new model_community_court_evidences();
            for (const item of evidenceItems) {
                if (!await evidences.add(server, accuserId, id, item)) {
                    throw new Error('Could not save court evidence.');
                }
            }
            const created = await this.getById(id);
            if (!created) throw new Error('Could not load the new court case.');
            setupComplete = true;
            return created;
        } catch (error) {
            if (caseId && !setupComplete) {
                await this.save(
                    {id: caseId, status: 'cancelled', closure_note: 'Case setup could not be completed.', closed_at: new Date()},
                    {where: {sql: "status IN ('awaiting_accusation', 'awaiting_defense')", values: []}}
                );
            }
            throw error;
        }
    }

    async get(server: string, caseNumber: number): Promise<CourtCase | null>
    {
        const result = await this.selectCases('server = $1 AND case_number = $2', [server, caseNumber], '', 1);
        return result.rows[0] ? (await this.parseCases(result.rows))[0] : null;
    }

    async getById(id: string): Promise<CourtCase | null>
    {
        const result = await this.selectCases('id = $1', [id], '', 1);
        return result.rows[0] ? (await this.parseCases(result.rows))[0] : null;
    }

    async saveMessage(id: string, channelId: string, messageId: string): Promise<void>
    {
        await this.save(
            {id, channel_id: channelId, message_id: messageId},
        );
    }

    async addAccusation(caseId: string, userId: string, argumentsText: string, evidenceItems: CourtEvidenceInput[]): Promise<CourtCase | null>
    {
        try {
            this.bind(caseId);
            const caseResult = await this.select(
                'server, accusation_arguments, status',
                [],
                `id = $1 AND status IN ('awaiting_accusation', 'awaiting_defense') AND defense IS NULL`
            );
            const participants = new model_community_court_case_participants();
            const isAccuser = caseResult.rows[0] ? await participants.hasRole(caseId, userId, 'accuser') : false;
            if (!caseResult.rows[0] || !isAccuser) {
                return null;
            }

            const evidences = new model_community_court_evidences();
            const evidenceCounts = await evidences.countForCase(caseId);
            const textLinkCount = evidenceItems.filter(item => item.kind === 'text' || item.kind === 'link').length;
            const imageCount = evidenceItems.filter(item => item.kind === 'image').length;
            if (
                evidenceCounts.text_link_count + textLinkCount > 2
                || evidenceCounts.image_count + imageCount > 2
            ) {
                return null;
            }

            const existingArguments = caseResult.rows[0].accusation_arguments as string | null;
            const previousArguments = String(existingArguments ?? '').trim();
            const combinedArguments = previousArguments
                ? `${previousArguments}\n\n${argumentsText.trim()}`
                : argumentsText.trim();
            const updated = await this.save(
                {
                    id: caseId,
                    accusation_arguments: combinedArguments,
                    status: caseResult.rows[0].status === 'awaiting_accusation' ? 'awaiting_defense' : caseResult.rows[0].status,
                },
                {where: {sql: "status = $1 AND defense IS NULL AND accusation_arguments IS NOT DISTINCT FROM $2", values: [caseResult.rows[0].status, existingArguments]}}
            );
            if (!updated) return null;

            for (const item of evidenceItems) {
                const inserted = await evidences.add(caseResult.rows[0].server, userId, caseId, item);
                if (!inserted) throw new Error('Could not insert court evidence.');
            }
            return this.getById(caseId);
        } catch (error) {
            throw error;
        }
    }

    async addDefense(caseId: string, userId: string, statement: string, voteHours: number): Promise<CourtCase | null>
    {
        const isAccused = await new model_community_court_case_participants().hasRole(caseId, userId, 'accused');
        if (!isAccused) return null;
        const updated = await this.save(
            {
                id: caseId,
                defense: statement.trim(),
                status: 'voting',
                voting_ends_at: new Date(Date.now() + voteHours * 60 * 60 * 1000),
            },
            {where: {sql: "status = 'awaiting_defense' AND defense IS NULL", values: []}}
        );
        return updated ? this.getById(caseId) : null;
    }

    async decline(caseId: string, userId: string): Promise<boolean>
    {
        const isAccused = await new model_community_court_case_participants().hasRole(caseId, userId, 'accused');
        if (!isAccused) return false;
        const result = await this.save(
            {id: caseId, status: 'declined', closed_at: new Date()},
            {where: {sql: "status IN ('awaiting_accusation', 'awaiting_defense')", values: []}}
        );
        return result !== false;
    }

    async vote(courtCase: CourtCase, userId: string, username: string, vote: CourtVote): Promise<boolean>
    {
        try {
            if (!await new model_server_members().upsertMember(courtCase.server, userId, username)) return false;
            this.bind(courtCase.id);
            this.bind(courtCase.server);
            const activeCase = await this.select(
                'id',
                [],
                `id = $1 AND server = $2 AND status = 'voting' AND voting_ends_at > CURRENT_TIMESTAMP`
            );
            if (!activeCase.rowCount) return false;
            const participants = new model_community_court_case_participants();
            const isParticipant = await participants.hasParticipant(courtCase.id, userId);
            if (isParticipant) return false;
            const votes = new model_community_court_votes();
            return votes.add(courtCase.server, userId, courtCase.id, vote);
        } catch (error) {
            throw error;
        }
    }

    async counts(caseId: string): Promise<Record<CourtVote, number>>
    {
        return new model_community_court_votes().counts(caseId);
    }

    async isParticipant(caseId: string, userId: string): Promise<boolean>
    {
        return new model_community_court_case_participants().hasParticipant(caseId, userId);
    }

    async report(courtCase: CourtCase, userId: string, username: string, reason: string): Promise<boolean>
    {
        if (!await new model_server_members().upsertMember(courtCase.server, userId, username)) return false;
        return new model_community_court_reports().add(courtCase.server, userId, courtCase.id, reason);
    }

    async hasReported(caseId: string, userId: string): Promise<boolean>
    {
        return new model_community_court_reports().hasReported(caseId, userId);
    }

    async abortVoting(caseId: string): Promise<void>
    {
        await this.save(
            {id: caseId, status: 'awaiting_defense', voting_ends_at: null},
            {where: {sql: "status = 'voting' AND message_id IS NULL", values: []}}
        );
    }

    async cancel(caseId: string, status: 'closed' | 'cancelled' | 'declined', verdict: string | null = null, note: string | null = null): Promise<boolean>
    {
        const result = await this.save(
            {id: caseId, status, verdict, closure_note: note, closed_at: new Date()},
            {where: {sql: "status IN ('awaiting_accusation', 'awaiting_defense', 'voting')", values: []}}
        );
        return result !== false;
    }

    async closeWithCurrentVotes(caseId: string, note: string | null): Promise<CourtCase | null>
    {
        try {
            this.bind(caseId);
            const activeCase = await this.select(
                'id',
                [],
                "id = $1 AND status = 'voting'"
            );
            if (!activeCase.rowCount) return null;

            const votes = new model_community_court_votes();
            const counts = await votes.counts(caseId);
            const verdict: CourtVerdict = counts.innocent > counts.guilty
                ? 'innocent'
                : counts.guilty > counts.innocent
                    ? 'guilty'
                    : 'tie';

            const updated = await this.save(
                {id: caseId, status: 'closed', verdict, closure_note: note, closed_at: new Date()},
                {where: {sql: "status = 'voting'", values: []}}
            );
            if (!updated) return null;
            return this.getById(caseId);
        } catch (error) {
            throw error;
        }
    }

    async dueCases(): Promise<CourtCase[]>
    {
        const result = await this.selectCases(
            "status = 'voting' AND voting_ends_at <= CURRENT_TIMESTAMP",
            [],
            'voting_ends_at',
            100
        );
        return this.parseCases(result.rows);
    }

    async finishVoting(caseId: string, verdict: string): Promise<boolean>
    {
        const result = await this.save(
            {id: caseId, status: 'closed', verdict, closed_at: new Date()},
            {where: {sql: "status = 'voting' AND voting_ends_at <= CURRENT_TIMESTAMP", values: []}}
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
            "server = $1 AND status IN ('closed', 'cancelled', 'declined')",
            [server],
            'closed_at DESC NULLS LAST',
            10
        );
        return this.parseCases(result.rows);
    }

    private async parseCases(rows: Array<Record<string, any>>): Promise<CourtCase[]>
    {
        if (!rows.length) return [];
        const caseIds = rows.map(row => String(row.id));
        const [participantsByCase, evidenceByCase] = await Promise.all([
            new model_community_court_case_participants().listForCases(caseIds),
            new model_community_court_evidences().listForCases(caseIds),
        ]);
        return rows.map(row => {
            const participants = participantsByCase.get(String(row.id)) ?? [];
            const accuser = participants.find(participant => participant.role === 'accuser');
            const accused = participants.find(participant => participant.role === 'accused');
            return {
                ...row,
                case_number: Number(row.case_number),
                accuser_id: accuser?.user_id ?? '',
                accused_id: accused?.user_id ?? '',
                evidence: evidenceByCase.get(String(row.id)) ?? [],
            } as CourtCase;
        });
    }
}
