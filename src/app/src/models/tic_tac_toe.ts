import {v7 as uuidV7} from 'uuid';
import type {PoolClient} from 'pg';
import database_pg from '#includes/database/database_pg.ts';
import log from '#includes/log.ts';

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

export default class model_tic_tac_toe
{
    table = 'tic_tac_toe';

    async createGame(game: GameRecord): Promise<boolean>
    {
        let client: PoolClient;
        try {
            client = await database_pg.createPool().connect();
        } catch (error) {
            log.warning(`Could not connect to save tic-tac-toe game ${game.id}: ${error}`);
            return false;
        }

        try {
            await client.query('BEGIN');
            await this.ensureServerMember(client, game.serverId, game.userId, game.username);
            await client.query(
                `INSERT INTO tic_tac_toe
                    (id, created_at, updated_at, created_by, server, user_id, against, status, win, level, played_spots)
                 VALUES ($1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, $2, $3, $4, $5, 'playing', NULL, $6, $7)`,
                [game.id, game.userId, game.serverId, game.userId, game.against, game.difficulty, JSON.stringify(game.board)]
            );
            await client.query('COMMIT');
            return true;
        } catch (error) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                log.warning(`Could not roll back tic-tac-toe game ${game.id}: ${rollbackError}`);
            }
            log.warning(`Could not create tic-tac-toe game ${game.id}: ${error}`);
            return false;
        } finally {
            client.release();
        }
    }

    async updateGame(gameId: string, board: ticTacToeMark[], status: ticTacToeStatus, winnerId: string | null): Promise<boolean>
    {
        try {
            const result = await database_pg.query(
                `UPDATE tic_tac_toe
                 SET played_spots = $1, status = $2, win = $3, updated_at = CURRENT_TIMESTAMP
                 WHERE id = $4`,
                [JSON.stringify(board), status, winnerId, gameId]
            );
            return result.rowCount === 1;
        } catch (error) {
            log.warning(`Could not update tic-tac-toe game ${gameId}: ${error}`);
            return false;
        }
    }

    private async ensureServerMember(client: PoolClient, serverId: string, userId: string, username: string): Promise<void>
    {
        await client.query(
            `INSERT INTO server_members (id, created_at, updated_at, created_by, server, user_id, username)
             VALUES ($1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'SYSTEM', $2, $3, $4)
             ON CONFLICT (server, user_id) DO UPDATE
             SET username = EXCLUDED.username, updated_at = CURRENT_TIMESTAMP`,
            [uuidV7(), serverId, userId, username]
        );
    }
}
