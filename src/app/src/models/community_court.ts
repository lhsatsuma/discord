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
import database from '#includes/database/database_pg.ts';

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

const caseSelect = `SELECT c.*,
    COALESCE((SELECT json_agg(json_build_object(
        'kind', e.kind,
        'content', e.content,
        'added_by', e.user_id,
        'added_at', e.created_at
    ) ORDER BY e.created_at, e.id)
    FROM community_court_evidences e WHERE e.case_id = c.id), '[]'::json) AS evidence,
    (SELECT user_id FROM community_court_case_participants WHERE case_id = c.id AND role = 'accuser') AS accuser_id,
    (SELECT user_id FROM community_court_case_participants WHERE case_id = c.id AND role = 'accused') AS accused_id
    FROM community_court_cases c`;

export default class model_community_court
{
    private async ensureMember(server: string, userId: string, username: string): Promise<void>
    {
        await database.query(
            `INSERT INTO server_members (id, server, user_id, username, created_by)
             VALUES ($1, $2, $3, $4, $3)
             ON CONFLICT (server, user_id) DO UPDATE SET username = EXCLUDED.username, updated_at = CURRENT_TIMESTAMP`,
            [uuidV7(), server, userId, username.slice(0, 255)]
        );
    }

    async open(server: string, accuserId: string, accuserName: string, accusedId: string, accusedName: string, accusation: string): Promise<CourtCase>
    {
        const client = await database.createPool().connect();
        try {
            await client.query('BEGIN');
            await client.query(
                `INSERT INTO server_members (id, server, user_id, username, created_by)
                 VALUES ($1, $2, $3, $4, $3), ($5, $2, $6, $7, $6)
                 ON CONFLICT (server, user_id) DO UPDATE SET username = EXCLUDED.username, updated_at = CURRENT_TIMESTAMP`,
                [uuidV7(), server, accuserId, accuserName.slice(0, 255), uuidV7(), accusedId, accusedName.slice(0, 255)]
            );
            const id = uuidV7();
            const [participantA, participantB] = [accuserId, accusedId].sort();
            const participantColumns = await client.query(
                `SELECT count(*)::int AS count
                 FROM information_schema.columns
                 WHERE table_schema = current_schema()
                   AND table_name = 'community_court_cases'
                   AND column_name IN ('participant_a', 'participant_b')`
            );
            const hasLegacyParticipantColumns = Number(participantColumns.rows[0]?.count) === 2;
            const inserted = hasLegacyParticipantColumns
                ? await client.query(
                    `INSERT INTO community_court_cases
                        (id, server, accusation, created_by, participant_a, participant_b)
                     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
                    [id, server, accusation.trim(), accuserId, participantA, participantB]
                )
                : await client.query(
                    `INSERT INTO community_court_cases (id, server, accusation, created_by)
                     VALUES ($1, $2, $3, $4) RETURNING *`,
                    [id, server, accusation.trim(), accuserId]
                );
            await client.query(
                `INSERT INTO community_court_case_participants (id, server, user_id, case_id, role, created_by)
                 VALUES ($1, $2, $3, $4, 'accuser', $3), ($5, $2, $6, $4, 'accused', $6)`,
                [uuidV7(), server, accuserId, id, uuidV7(), accusedId]
            );
            await client.query('COMMIT');
            return {...inserted.rows[0], accuser_id: accuserId, accused_id: accusedId, evidence: []} as CourtCase;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async get(server: string, caseNumber: number): Promise<CourtCase | null>
    {
        const result = await database.query(`${caseSelect} WHERE c.server = $1 AND c.case_number = $2`, [server, caseNumber]);
        return result.rows[0] ? this.parseCase(result.rows[0]) : null;
    }

    async getById(id: string): Promise<CourtCase | null>
    {
        const result = await database.query(`${caseSelect} WHERE c.id = $1`, [id]);
        return result.rows[0] ? this.parseCase(result.rows[0]) : null;
    }

    async saveMessage(id: string, channelId: string, messageId: string): Promise<void>
    {
        await database.query(
            'UPDATE community_court_cases SET channel_id = $2, message_id = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
            [id, channelId, messageId]
        );
    }

    async addAccusation(caseId: string, userId: string, argumentsText: string, evidenceItems: CourtEvidenceInput[]): Promise<CourtCase | null>
    {
        const client = await database.createPool().connect();
        try {
            await client.query('BEGIN');
            const caseResult = await client.query(
                `SELECT c.server
                 FROM community_court_cases c
                 WHERE c.id = $1 AND c.status IN ('awaiting_accusation', 'awaiting_defense') AND c.defense IS NULL
                   AND EXISTS (SELECT 1 FROM community_court_case_participants p WHERE p.case_id = c.id AND p.user_id = $2 AND p.role = 'accuser')
                 FOR UPDATE OF c`,
                [caseId, userId]
            );
            if (!caseResult.rows[0]) {
                await client.query('ROLLBACK');
                return null;
            }

            const evidenceCounts = await client.query(
                `SELECT count(*) FILTER (WHERE kind IN ('text', 'link'))::int AS text_link_count,
                        count(*) FILTER (WHERE kind = 'image')::int AS image_count
                 FROM community_court_evidences
                 WHERE case_id = $1`,
                [caseId]
            );
            const textLinkCount = evidenceItems.filter(item => item.kind === 'text' || item.kind === 'link').length;
            const imageCount = evidenceItems.filter(item => item.kind === 'image').length;
            if (
                Number(evidenceCounts.rows[0].text_link_count) + textLinkCount > 2
                || Number(evidenceCounts.rows[0].image_count) + imageCount > 2
            ) {
                await client.query('ROLLBACK');
                return null;
            }

            await client.query(
                `UPDATE community_court_cases
                 SET accusation_arguments = CASE WHEN accusation_arguments IS NULL OR accusation_arguments = ''
                     THEN $2 ELSE accusation_arguments || E'\\n\\n' || $2 END,
                     status = CASE WHEN status = 'awaiting_accusation' THEN 'awaiting_defense' ELSE status END,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [caseId, argumentsText.trim()]
            );

            for (const item of evidenceItems) {
                await client.query(
                    `INSERT INTO community_court_evidences (id, server, user_id, case_id, kind, content, created_by)
                     VALUES ($1, $2, $3, $4, $5, $6, $3)`,
                    [uuidV7(), caseResult.rows[0].server, userId, caseId, item.kind, item.content]
                );
            }
            await client.query('COMMIT');
            return this.getById(caseId);
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async addDefense(caseId: string, userId: string, statement: string, voteHours: number): Promise<CourtCase | null>
    {
        const result = await database.query(
            `UPDATE community_court_cases c
             SET defense = $3, status = CASE WHEN c.accusation_arguments IS NOT NULL THEN 'voting' ELSE 'awaiting_accusation' END,
                 voting_ends_at = CASE WHEN c.accusation_arguments IS NOT NULL THEN CURRENT_TIMESTAMP + ($4 * INTERVAL '1 hour') ELSE NULL END,
                 updated_at = CURRENT_TIMESTAMP
             WHERE c.id = $1 AND c.status = 'awaiting_defense' AND c.defense IS NULL
               AND c.accusation_arguments IS NOT NULL
               AND EXISTS (SELECT 1 FROM community_court_case_participants p WHERE p.case_id = c.id AND p.user_id = $2 AND p.role = 'accused')
             RETURNING c.id`,
            [caseId, userId, statement.trim(), voteHours]
        );
        return result.rows[0] ? this.getById(caseId) : null;
    }

    async decline(caseId: string, userId: string): Promise<boolean>
    {
        const result = await database.query(
            `UPDATE community_court_cases c SET status = 'declined', closed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
             WHERE c.id = $1 AND c.status IN ('awaiting_accusation', 'awaiting_defense')
               AND EXISTS (SELECT 1 FROM community_court_case_participants p WHERE p.case_id = c.id AND p.user_id = $2 AND p.role = 'accused')
             RETURNING c.id`,
            [caseId, userId]
        );
        return result.rowCount === 1;
    }

    async vote(courtCase: CourtCase, userId: string, username: string, vote: CourtVote): Promise<boolean>
    {
        await this.ensureMember(courtCase.server, userId, username);
        const client = await database.createPool().connect();
        try {
            await client.query('BEGIN');
            const activeCase = await client.query(
                `SELECT id FROM community_court_cases
                 WHERE id = $1 AND server = $2 AND status = 'voting' AND voting_ends_at > CURRENT_TIMESTAMP
                 FOR UPDATE`,
                [courtCase.id, courtCase.server]
            );
            if (!activeCase.rowCount) {
                await client.query('ROLLBACK');
                return false;
            }
            const participant = await client.query(
                'SELECT 1 FROM community_court_case_participants WHERE case_id = $1 AND user_id = $2',
                [courtCase.id, userId]
            );
            if (participant.rowCount) {
                await client.query('ROLLBACK');
                return false;
            }
            const result = await client.query(
                `INSERT INTO community_court_votes (id, server, user_id, case_id, vote, created_by)
                 VALUES ($1, $2, $3, $4, $5, $3) ON CONFLICT (case_id, user_id) DO NOTHING`,
                [uuidV7(), courtCase.server, userId, courtCase.id, vote]
            );
            await client.query('COMMIT');
            return result.rowCount === 1;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async counts(caseId: string): Promise<Record<CourtVote, number>>
    {
        const result = await database.query(
            'SELECT vote, count(*)::int AS count FROM community_court_votes WHERE case_id = $1 GROUP BY vote',
            [caseId]
        );
        const counts: Record<CourtVote, number> = {innocent: 0, guilty: 0, abstain: 0};
        for (const row of result.rows) {
            if (row.vote in counts) counts[row.vote as CourtVote] = Number(row.count);
        }
        return counts;
    }

    async isParticipant(caseId: string, userId: string): Promise<boolean>
    {
        const result = await database.query(
            'SELECT 1 FROM community_court_case_participants WHERE case_id = $1 AND user_id = $2',
            [caseId, userId]
        );
        return result.rowCount === 1;
    }

    async report(courtCase: CourtCase, userId: string, username: string, reason: string): Promise<boolean>
    {
        await this.ensureMember(courtCase.server, userId, username);
        const result = await database.query(
            `INSERT INTO community_court_reports (id, server, user_id, case_id, reason, created_by)
             VALUES ($1, $2, $3, $4, $5, $3) ON CONFLICT (case_id, user_id) DO NOTHING`,
            [uuidV7(), courtCase.server, userId, courtCase.id, reason.trim()]
        );
        return result.rowCount === 1;
    }

    async hasReported(caseId: string, userId: string): Promise<boolean>
    {
        const result = await database.query(
            'SELECT 1 FROM community_court_reports WHERE case_id = $1 AND user_id = $2',
            [caseId, userId]
        );
        return result.rowCount === 1;
    }

    async abortVoting(caseId: string): Promise<void>
    {
        await database.query(
            `UPDATE community_court_cases SET status = 'awaiting_defense', voting_ends_at = NULL, updated_at = CURRENT_TIMESTAMP
             WHERE id = $1 AND status = 'voting' AND message_id IS NULL`,
            [caseId]
        );
    }

    async cancel(caseId: string, status: 'closed' | 'cancelled' | 'declined', verdict: string | null = null, note: string | null = null): Promise<boolean>
    {
        const result = await database.query(
            `UPDATE community_court_cases SET status = $2, verdict = $3, closure_note = $4, closed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
             WHERE id = $1 AND status IN ('awaiting_accusation', 'awaiting_defense', 'voting') RETURNING id`,
            [caseId, status, verdict, note]
        );
        return result.rowCount === 1;
    }

    async closeWithCurrentVotes(caseId: string, note: string | null): Promise<CourtCase | null>
    {
        const client = await database.createPool().connect();
        try {
            await client.query('BEGIN');
            const activeCase = await client.query(
                `SELECT id FROM community_court_cases WHERE id = $1 AND status = 'voting' FOR UPDATE`,
                [caseId]
            );
            if (!activeCase.rowCount) {
                await client.query('ROLLBACK');
                return null;
            }

            const result = await client.query(
                'SELECT vote, count(*)::int AS count FROM community_court_votes WHERE case_id = $1 GROUP BY vote',
                [caseId]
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

            await client.query(
                `UPDATE community_court_cases
                 SET status = 'closed', verdict = $2, closure_note = $3, closed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [caseId, verdict, note]
            );
            await client.query('COMMIT');
            return this.getById(caseId);
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async dueCases(): Promise<CourtCase[]>
    {
        const result = await database.query(
            `${caseSelect} WHERE c.status = 'voting' AND c.voting_ends_at <= CURRENT_TIMESTAMP ORDER BY c.voting_ends_at LIMIT 100`
        );
        return result.rows.map((row: Record<string, unknown>) => this.parseCase(row));
    }

    async finishVoting(caseId: string, verdict: string): Promise<boolean>
    {
        const result = await database.query(
            `UPDATE community_court_cases SET status = 'closed', verdict = $2, closed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
             WHERE id = $1 AND status = 'voting' AND voting_ends_at <= CURRENT_TIMESTAMP RETURNING id`,
            [caseId, verdict]
        );
        return result.rowCount === 1;
    }

    async setMessage(caseId: string, channelId: string, messageId: string): Promise<void>
    {
        await this.saveMessage(caseId, channelId, messageId);
    }

    async history(server: string): Promise<CourtCase[]>
    {
        const result = await database.query(
            `${caseSelect} WHERE c.server = $1 AND c.status IN ('closed', 'cancelled', 'declined') ORDER BY c.closed_at DESC NULLS LAST LIMIT 10`,
            [server]
        );
        return result.rows.map((row: Record<string, unknown>) => this.parseCase(row));
    }

    private parseCase(row: Record<string, any>): CourtCase
    {
        const evidence = Array.isArray(row.evidence) ? row.evidence : JSON.parse(String(row.evidence ?? '[]'));
        return {
            ...row,
            case_number: Number(row.case_number),
            evidence: evidence.map((item: Record<string, string>) => ({
                kind: item.kind ?? (item.url ? 'link' : 'text'),
                content: item.content ?? item.url ?? '',
                added_by: item.added_by,
                added_at: item.added_at,
            })),
        } as CourtCase;
    }
}
