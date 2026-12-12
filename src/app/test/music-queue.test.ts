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

import assert from 'node:assert/strict';
import test from 'node:test';
import type {QueryResult} from 'pg';

process.env.DISCORD_BOT_TOKEN = 'test-token';
process.env.DISCORD_BOT_ID = '12345678901234567';
process.env.DISCORD_BOT_ADMIN_CHANNEL = '12345678901234567';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_USER = 'test';
process.env.DB_PASSWORD = 'test';
process.env.DB_NAME = 'test';
process.env.DB_PORT = '5432';
process.env.TZ = 'UTC';
;(globalThis as typeof globalThis & {entryMode: string}).entryMode = 'test';

const [{default: database}, {default: musicQueue}, {default: musicQueueSongs}] = await Promise.all([
    import('../src/includes/database/database_pg.ts'),
    import('../src/models/music_queue.ts'),
    import('../src/models/music_queue_songs.ts'),
]);

const originalQuery = database.query.bind(database);
const originalBeginTransaction = database.beginTransaction.bind(database);
const originalCommit = database.commit.bind(database);
const originalRollBack = database.rollBack.bind(database);

test.after(() => {
    database.query = originalQuery;
    database.beginTransaction = originalBeginTransaction;
    database.commit = originalCommit;
    database.rollBack = originalRollBack;
});

test('creates a fresh queue in one transaction and returns the previous queue ID', async () => {
    const transactionId = Symbol('music queue test');
    const statements: string[] = [];

    database.beginTransaction = async () => transactionId;
    database.commit = async id => id === transactionId;
    database.rollBack = async () => false;
    database.query = async (sql: string, params?: unknown[], id?: symbol) => {
        assert.equal(id, transactionId);
        statements.push(sql);

        if (sql.startsWith('SELECT id, server FROM music_queue')) {
            assert.deepEqual(params, ['server-1']);
            return {rows: [{id: 'old-queue'}], rowCount: 1} as QueryResult;
        }
        if (sql.startsWith('DELETE FROM music_queue')) {
            assert.deepEqual(params, ['old-queue']);
            return {rows: [], rowCount: 1} as QueryResult;
        }
        if (sql.startsWith('INSERT INTO music_queue')) {
            assert.ok(params?.includes('server-1'));
            return {rows: [], rowCount: 1} as QueryResult;
        }
        throw new Error(`Unexpected SQL in music queue test: ${sql}`);
    };

    const result = await new musicQueue().createFreshForServer('server-1');

    assert.ok(result);
    assert.equal(result.previousQueueId, 'old-queue');
    assert.equal(result.server, 'server-1');
    assert.equal(statements.length, 3);
    assert.ok(statements[0].includes('FOR UPDATE'));
    assert.ok(statements[1].startsWith('DELETE FROM music_queue'));
    assert.ok(statements[2].startsWith('INSERT INTO music_queue'));
});

test('creates a queue without deleting when the server has no existing queue', async () => {
    const transactionId = Symbol('new music queue test');
    const statements: string[] = [];

    database.beginTransaction = async () => transactionId;
    database.commit = async id => id === transactionId;
    database.rollBack = async () => false;
    database.query = async (sql: string, params?: unknown[], id?: symbol) => {
        assert.equal(id, transactionId);
        statements.push(sql);

        if (sql.startsWith('SELECT id, server FROM music_queue')) {
            assert.deepEqual(params, ['server-2']);
            return {rows: [], rowCount: 0} as QueryResult;
        }
        if (sql.startsWith('INSERT INTO music_queue')) {
            assert.ok(params?.includes('server-2'));
            return {rows: [], rowCount: 1} as QueryResult;
        }
        throw new Error(`Unexpected SQL in new music queue test: ${sql}`);
    };

    const result = await new musicQueue().createFreshForServer('server-2');

    assert.ok(result);
    assert.equal(result.previousQueueId, null);
    assert.equal(result.server, 'server-2');
    assert.equal(statements.length, 2);
    assert.ok(statements[0].includes('FOR UPDATE'));
    assert.ok(statements[1].startsWith('INSERT INTO music_queue'));
});

test('stores the announcement channel on the queue', async () => {
    let updateParameters: unknown[] = [];

    database.query = async (sql: string, params?: unknown[]) => {
        assert.match(sql, /^UPDATE music_queue SET channel_id = \$1, updated_at = \$2 WHERE id = \$3$/);
        updateParameters = params ?? [];
        return {rows: [], rowCount: 1} as QueryResult;
    };

    const updated = await new musicQueue().setAnnouncementChannel('queue-1', 'channel-1');

    assert.equal(updated, true);
    assert.deepEqual(updateParameters.slice(0, 1), ['channel-1']);
    assert.equal(updateParameters[2], 'queue-1');
});

test('rolls back fresh queue creation when inserting the replacement fails', async () => {
    const transactionId = Symbol('music queue rollback test');
    let rolledBack = false;

    database.beginTransaction = async () => transactionId;
    database.commit = async () => true;
    database.rollBack = async id => {
        rolledBack = id === transactionId;
        return rolledBack;
    };
    database.query = async (sql: string, _params?: unknown[], id?: symbol) => {
        assert.equal(id, transactionId);
        if (sql.startsWith('SELECT id, server FROM music_queue')) {
            return {rows: [{id: 'old-queue'}], rowCount: 1} as QueryResult;
        }
        if (sql.startsWith('DELETE FROM music_queue')) {
            return {rows: [], rowCount: 1} as QueryResult;
        }
        if (sql.startsWith('INSERT INTO music_queue')) {
            throw new Error('simulated insert failure');
        }
        throw new Error(`Unexpected SQL in music queue rollback test: ${sql}`);
    };

    const result = await new musicQueue().createFreshForServer('server-1');

    assert.equal(result, false);
    assert.equal(rolledBack, true);
});

test('stores and selects the requester ID for queue songs', async () => {
    const requesterId = '123456789012345678';
    const selectedSongs = [{
        id: 'song-1',
        queue_id: 'queue-1',
        title: 'Track',
        source: 'youtube',
        source_url: 'https://music.youtube.com/watch?v=track',
        duration_seconds: 120,
        queue_number: 1,
        skipped: false,
        played: false,
        file_path: null,
        created_by: requesterId,
    }];
    const statements: string[] = [];

    database.query = async (sql: string, params?: unknown[]) => {
        statements.push(sql);
        if (sql.startsWith('SELECT id, queue_id')) {
            assert.match(sql, /file_path, created_by/);
            return {rows: selectedSongs, rowCount: selectedSongs.length} as QueryResult;
        }
        if (sql.startsWith('INSERT INTO music_queue_songs')) {
            assert.ok(params?.includes(requesterId));
            return {rows: [], rowCount: 1} as QueryResult;
        }
        throw new Error(`Unexpected SQL in music queue song test: ${sql}`);
    };

    const model = new musicQueueSongs();
    const inserted = await model.addSong({
        ...selectedSongs[0],
        created_by: requesterId,
    });
    const listed = await model.listForQueue('queue-1');

    assert.ok(inserted);
    assert.equal(inserted.created_by, requesterId);
    assert.deepEqual(listed, selectedSongs);
    assert.equal(statements.length, 2);
});
