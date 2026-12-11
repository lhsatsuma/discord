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

const {default: MusicYtdlp} = await import('../src/includes/music/music_ytdlp.ts');
const [{default: YoutubeMusicSource}, {default: SoundcloudMusicSource}] = await Promise.all([
    import('../src/includes/music/music_source_youtube.ts'),
    import('../src/includes/music/music_source_soundcloud.ts'),
]);

const soundCloudTrack = JSON.stringify({
    title: 'SoundCloud result',
    duration: 120,
    webpage_url: 'https://soundcloud.com/artist/track',
    extractor_key: 'Soundcloud',
});

test('falls back to SoundCloud when YouTube has no playable result', async () => {
    const queries: string[] = [];
    const musicYtdlp = new MusicYtdlp([
        new YoutubeMusicSource(),
        new SoundcloudMusicSource(),
    ], async args => {
        queries.push(args[args.length - 1]);
        return queries.length === 1 ? JSON.stringify({entries: []}) : soundCloudTrack;
    });
    const track = await musicYtdlp.resolveTrack('track name', ['youtube', 'soundcloud']);

    assert.equal(track.source, 'soundcloud');
    assert.deepEqual(queries, ['ytsearch1:track name', 'scsearch1:track name']);
});

test('does not treat a YouTube tool failure as a missing result or try SoundCloud', async () => {
    const toolError = new Error('YouTube network unavailable');
    const queries: string[] = [];
    const musicYtdlp = new MusicYtdlp([
        new YoutubeMusicSource(),
        new SoundcloudMusicSource(),
    ], async args => {
        queries.push(args[args.length - 1]);
        throw toolError;
    });

    await assert.rejects(
        () => musicYtdlp.resolveTrack('track name', ['youtube', 'soundcloud']),
        error => error === toolError
    );
    assert.deepEqual(queries, ['ytsearch1:track name']);
});

test('does not report a SoundCloud tool failure as a missing track', async () => {
    const toolError = new Error('SoundCloud network unavailable');
    const musicYtdlp = new MusicYtdlp([new SoundcloudMusicSource()], async () => {
        throw toolError;
    });

    await assert.rejects(
        () => musicYtdlp.resolveTrack('track name', ['soundcloud']),
        error => error === toolError
    );
});
