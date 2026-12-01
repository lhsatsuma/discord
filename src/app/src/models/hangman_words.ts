/*
 * Copyright (C) 2025 Luis Satsuma
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import {v7 as uuidV7} from 'uuid';
import type {PoolClient} from 'pg';
import database_pg from '#includes/database/database_pg.ts';
import log from '#includes/log.ts';
import model_base from '#models/base.ts';

export interface hangmanWordRecord
{
    id: string;
    word: string;
    difficulty: number;
    hints: string[];
}

export interface hangmanPlayerResult
{
    userId: string;
    username: string;
    totalGuessed: number;
    points: number;
}

export default class model_hangman_words extends model_base
{
    table = 'hangman_words';

    async randomWord(locale: string, difficulty: number): Promise<hangmanWordRecord | null | false>
    {
        try {
            const result = await this.query(
                `SELECT word.id,
                        word.word,
                        word.difficulty,
                        array_agg(hint.hint ORDER BY hint.position) AS hints
                 FROM hangman_words AS word
                 INNER JOIN games_categorys AS category ON category.id = word.category
                 INNER JOIN hangman_hints AS hint ON hint.word = word.id
                 WHERE category.locale = $1 AND word.difficulty = $2 AND word.approved = true
                 GROUP BY word.id
                 ORDER BY random()
                 LIMIT 1`,
                [locale, difficulty]
            );
            if (!result.rows.length) return null;

            const row = result.rows[0] as {id: string; word: string; difficulty: number; hints: string[]};
            return {...row, difficulty: Number(row.difficulty), hints: row.hints.slice(0, 4)};
        } catch (error) {
            log.warning(`Could not choose a hangman word for ${locale} difficulty ${difficulty}: ${error}`);
            return false;
        }
    }

    async recordResults(serverId: string, wordId: string, players: hangmanPlayerResult[]): Promise<boolean>
    {
        let client: PoolClient;
        try {
            client = await database_pg.createPool().connect();
        } catch (error) {
            log.warning(`Could not connect to save hangman results for server ${serverId}: ${error}`);
            return false;
        }
        try {
            await client.query('BEGIN');
            for (const player of players) {
                await this.ensureServerMember(client, serverId, player.userId, player.username);
                await client.query(
                    `INSERT INTO hangman_members
                        (id, created_at, updated_at, created_by, word, server, user_id, total_guessed, points)
                     VALUES ($1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, $2, $3, $4, $5, $6, $7)`,
                    [uuidV7(), player.userId, wordId, serverId, player.userId, player.totalGuessed, player.points]
                );
            }
            await client.query('COMMIT');
            return true;
        } catch (error) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                log.warning(`Could not roll back hangman results: ${rollbackError}`);
            }
            log.warning(`Could not save hangman results for server ${serverId}: ${error}`);
            return false;
        } finally {
            client.release();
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
