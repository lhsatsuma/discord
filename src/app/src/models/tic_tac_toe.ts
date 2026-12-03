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

            const saved = await this.insert({
                id: game.id,
                created_by: game.userId,
                server: game.serverId,
                user_id: game.userId,
                against: game.against,
                status: 'playing',
                win: null,
                level: game.difficulty,
                played_spots: JSON.stringify(game.board),
            });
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

    async updateGame(gameId: string, board: ticTacToeMark[], status: ticTacToeStatus, winnerId: string | null): Promise<boolean>
    {
        const updated = await this.updateWhere({
            id: gameId,
            played_spots: JSON.stringify(board),
            status,
            win: winnerId,
        }, 'id = $1', [gameId]);
        return updated !== false;
    }
}
