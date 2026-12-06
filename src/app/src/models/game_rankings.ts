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
import model_server_members from '#models/server_members.ts';
import {fieldTypeInterface} from '../interfaces/fieldInterface.ts';
import type {fieldInterface} from '../interfaces/fieldInterface.ts';

const rankingFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, minLength: 36, maxLength: 36, pk: true},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
    server: {label: 'Server', type: fieldTypeInterface.string, maxLength: 255},
    user_id: {label: 'User ID', type: fieldTypeInterface.string, maxLength: 255},
    points: {label: 'Points', type: fieldTypeInterface.number},
} as const satisfies Record<string, fieldInterface>;

export interface gameRankingRecord
{
    user_id: string;
    username: string;
    points: number;
}

export default class model_game_rankings extends model_base
{
    table = 'game_rankings';
    fields: Record<string, fieldInterface> = rankingFields;

    async spendPoints(server: string, userId: string, amount: number): Promise<'spent' | 'insufficient' | false>
    {
        if (!Number.isFinite(amount) || amount <= 0) return false;
        try {
            for (let attempt = 0; attempt < 3; attempt++) {
                this.resetFields();
                const selected = await this.select(
                    'id, points',
                    [],
                    `server = ${this.bind(server)} AND user_id = ${this.bind(userId)}`,
                    '',
                    1
                );
                const current = selected.rows[0] as {id: string; points: string | number} | undefined;
                if (!current) return 'insufficient';
                const oldPoints = Number(current.points);
                if (oldPoints < amount) return 'insufficient';
                const saved = await this.save(
                    {id: current.id, points: oldPoints - amount},
                    {where: {sql: 'points = $1 AND points >= $2', values: [oldPoints, amount]}}
                );
                if (saved) return 'spent';
            }
            return false;
        } catch (error) {
            log.warning(`Could not spend game ranking points for ${server}/${userId}: ${error}`);
            return false;
        }
    }

    async addPoints(server: string, userId: string, points: number): Promise<boolean>
    {
        if (!Number.isFinite(points) || points === 0) return true;
        try {
            for (let attempt = 0; attempt < 3; attempt++) {
                this.resetFields();
                const selected = await this.select(
                    'id, server, user_id, points',
                    [],
                    `server = ${this.bind(server)} AND user_id = ${this.bind(userId)}`,
                    '',
                    1
                );
                if (!selected.rows.length) {
                    const inserted = await this.save({server, user_id: userId, points, created_by: userId}, {forceInsert: true});
                    if (inserted) return true;
                    // A concurrent first score may have inserted this composite key.
                    continue;
                }

                const current = selected.rows[0] as {id: string; points: string | number};
                const oldPoints = Number(current.points);
                const saved = await this.save(
                    {id: current.id, points: oldPoints + points},
                    {where: {sql: 'points = $1', values: [oldPoints]}}
                );
                if (saved) return true;
            }
            return false;
        } catch (error) {
            log.warning(`Could not update game ranking for ${server}/${userId}: ${error}`);
            return false;
        }
    }

    async getRanking(server: string, userId: string, limit = 10): Promise<{top: gameRankingRecord[]; current: gameRankingRecord & {position: number}} | false>
    {
        try {
            const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 10;
            const topScores = safeLimit
                ? await this.select(
                    'user_id, points',
                    [],
                    `server = ${this.bind(server)}`,
                    'points DESC, user_id ASC',
                    safeLimit
                )
                : {rows: []};
            const currentScoreResult = await this.select(
                'points',
                [],
                `server = ${this.bind(server)} AND user_id = ${this.bind(userId)}`,
                '',
                1
            );
            const currentScore = currentScoreResult.rows[0] as {points: string | number} | undefined;
            const currentPoints = currentScore ? Number(currentScore.points) : 0;
            const topRows = (topScores.rows as Array<{user_id: string; points: string | number}>).map(row => ({
                user_id: row.user_id,
                points: Number(row.points),
            }));
            let currentPosition = topRows.findIndex(row => row.user_id === userId) + 1;
            if (!currentPosition) {
                const preceding = await this.select(
                    'COUNT(*)::int AS preceding',
                    [],
                    `server = ${this.bind(server)}
                     AND (points > ${this.bind(currentPoints)}
                          OR (points = ${this.bind(currentPoints)} AND user_id < ${this.bind(userId)}))`
                );
                currentPosition = Number(preceding.rows[0]?.preceding ?? 0) + 1;
            }

            const rows = [...topRows];
            const currentIndex = rows.findIndex(row => row.user_id === userId);
            if (currentIndex < 0 && currentPosition <= safeLimit) {
                rows.push({user_id: userId, points: currentPoints});
            }
            rows.sort((left, right) => right.points - left.points || left.user_id.localeCompare(right.user_id));
            const usernames = await new model_server_members().getUsernamesByIds(
                server,
                [...new Set([...rows.map(row => row.user_id), userId])]
            );
            const rankedRows = rows.map(row => ({...row, username: usernames[row.user_id] ?? row.user_id}));
            const current = {
                user_id: userId,
                points: currentPoints,
                username: usernames[userId] ?? userId,
                position: currentPosition,
            };
            return {
                top: rankedRows.slice(0, safeLimit),
                current,
            };
        } catch (error) {
            log.warning(`Could not load game ranking for server ${server}: ${error}`);
            return false;
        }
    }
}
