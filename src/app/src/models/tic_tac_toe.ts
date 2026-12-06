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
import model_server_members from '#models/server_members.ts';
import model_game_rankings from '#models/game_rankings.ts';
import {fieldTypeInterface} from '../interfaces/fieldInterface.ts';
import type {fieldInterface} from '../interfaces/fieldInterface.ts';

export type ticTacToeMark = 'X' | 'O' | null;
export type ticTacToeDifficulty = 'easy' | 'medium' | 'hard';
export type ticTacToeStatus = 'playing' | 'won' | 'draw' | 'timeout';

type GameRecord = {
    id: string;
    serverId: string;
    userId: string;
    username: string;
    against: string;
    difficulty: ticTacToeDifficulty | null;
    board: ticTacToeMark[];
};

const ticTacToeFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, minLength: 36, maxLength: 36, pk: true},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
    server: {label: 'Server', type: fieldTypeInterface.string, maxLength: 255},
    user_id: {label: 'User ID', type: fieldTypeInterface.string, maxLength: 255},
    against: {label: 'Against', type: fieldTypeInterface.string, maxLength: 36},
    status: {label: 'Status', type: fieldTypeInterface.string, maxLength: 255},
    win: {label: 'Winner', type: fieldTypeInterface.string, maxLength: 36},
    level: {label: 'Level', type: fieldTypeInterface.string, maxLength: 255},
    played_spots: {label: 'Played Spots', type: fieldTypeInterface.text},
} as const satisfies Record<string, fieldInterface>;

export default class model_tic_tac_toe extends model_base
{
    table = 'tic_tac_toe';
    fields: Record<string, fieldInterface> = ticTacToeFields;

    async createGame(game: GameRecord): Promise<boolean>
    {
        try {
            if (!await new model_server_members().upsertMember(game.serverId, game.userId, game.username)) return false;
            if (!await this.beginTransaction()) return false;

            const saved = await this.save({
                id: game.id,
                created_by: game.userId,
                server: game.serverId,
                user_id: game.userId,
                against: game.against,
                status: 'playing',
                win: null,
                level: game.difficulty,
                played_spots: JSON.stringify(game.board),
            }, {forceInsert: true});
            if (!saved) {
                await this.rollBack();
                return false;
            }

            return await this.commit();
        } catch {
            await this.rollBack().catch(() => false);
            return false;
        }
    }

    async updateGame(gameId: string, board: ticTacToeMark[], status: ticTacToeStatus, winnerId: string | null, usernames: Record<string, string> = {}): Promise<boolean>
    {
        try {
            const saved = await this.save(
                {id: gameId, played_spots: JSON.stringify(board), status, win: winnerId},
                {where: {sql: "status = $1", values: ['playing']}}
            );
            if (!saved) {
                const latest = await this.select('status', [], `id = ${this.bind(gameId)}`, '', 1);
                const latestStatus = latest.rows[0] as {status: ticTacToeStatus} | undefined;
                return latestStatus ? latestStatus.status !== 'playing' : false;
            }
            if (status !== 'won' || !winnerId) return true;

            const selected = await this.select(
                'server, user_id, against, level',
                [],
                `id = ${this.bind(gameId)}`,
                '',
                1
            );
            const game = selected.rows[0] as {server: string; user_id: string; against: string; level: ticTacToeDifficulty | null} | undefined;
            if (!game) return false;

            const isMemberGame = game.level === null;
            if (!isMemberGame && winnerId !== game.user_id) return true;
            const loserId = winnerId === game.user_id ? game.against : game.user_id;
            const winnerPoints = isMemberGame ? 30 : game.level === 'easy' ? 5 : game.level === 'medium' ? 10 : 15;
            const loserPoints = isMemberGame ? -10 : 0;
            const members = new model_server_members();
            if (!await members.upsertMember(game.server, winnerId, usernames[winnerId] ?? winnerId)) return false;
            if (loserPoints && !await members.upsertMember(game.server, loserId, usernames[loserId] ?? loserId)) return false;
            const rankings = new model_game_rankings();
            if (!await rankings.addPoints(game.server, winnerId, winnerPoints)) return false;
            if (loserPoints && !await rankings.addPoints(game.server, loserId, loserPoints)) return false;
            return true;
        } catch {
            return false;
        }
    }
}
