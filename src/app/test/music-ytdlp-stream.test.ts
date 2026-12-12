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
import {spawn} from 'node:child_process';
import test from 'node:test';
import type {ProcessSpawner} from '../src/includes/music/music_ytdlp.ts';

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

const [{default: MusicYtdlp}, {default: SoundcloudMusicSource}] = await Promise.all([
    import('../src/includes/music/music_ytdlp.ts'),
    import('../src/includes/music/music_source_soundcloud.ts'),
]);
const {default: config} = await import('../src/includes/config.ts');

test('streams yt-dlp output through the transcoder process with configured cookies', async () => {
    const originalCookiesFile = config.YTDLP_COOKIES_FILE;
    config.YTDLP_COOKIES_FILE = 'C:\\private\\youtube-cookies.txt';
    const commandArgs = new Map<string, string[]>();
    const processSpawner: ProcessSpawner = (command, _args, options) => {
        commandArgs.set(command, _args);
        const script = command === 'yt-dlp'
            ? "process.stdout.write(Buffer.from('music-data'))"
            : 'process.stdin.pipe(process.stdout)';
        return spawn(process.execPath, ['-e', script], options);
    };
    try {
        const musicYtdlp = new MusicYtdlp([new SoundcloudMusicSource()], undefined, processSpawner);
        const stream = musicYtdlp.createAudioStream('https://soundcloud.com/artist/track');
        const chunks: Buffer[] = [];

        for await (const chunk of stream.output) chunks.push(Buffer.from(chunk));
        await stream.finished;

        assert.equal(Buffer.concat(chunks).toString(), 'music-data');
        assert.ok(commandArgs.get('yt-dlp')?.includes('--cookies'));
        const ytDlpArgs = commandArgs.get('yt-dlp') ?? [];
        assert.equal(ytDlpArgs[ytDlpArgs.indexOf('--cookies') + 1], 'C:\\private\\youtube-cookies.txt');
        assert.ok(ytDlpArgs.includes('--js-runtimes'));
        assert.equal(ytDlpArgs[ytDlpArgs.indexOf('--js-runtimes') + 1], `node:${process.execPath}`);
        assert.equal(ytDlpArgs[ytDlpArgs.indexOf('--format') + 1], 'bestaudio[abr<=128]/bestaudio/best');
        assert.ok(!commandArgs.get('ffmpeg')?.includes('--cookies'));
    } finally {
        config.YTDLP_COOKIES_FILE = originalCookiesFile;
    }
});

test('cancelling a stream terminates both child processes', async () => {
    const children: ReturnType<typeof spawn>[] = [];
    const processSpawner: ProcessSpawner = (_command, _args, options) => {
        const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], options);
        children.push(child);
        return child;
    };
    const musicYtdlp = new MusicYtdlp([new SoundcloudMusicSource()], undefined, processSpawner);
    const stream = musicYtdlp.createAudioStream('https://soundcloud.com/artist/track');

    stream.cancel();
    await stream.finished;

    assert.equal(children.length, 2);
    assert.ok(children.every(child => child.killed));
});

test('lists available formats when yt-dlp cannot select one', async () => {
    const diagnosticArgs: string[][] = [];
    let diagnosticIncludedStderr = false;
    const processSpawner: ProcessSpawner = (command, _args, options) => {
        const script = command === 'yt-dlp'
            ? "process.stderr.write('ERROR: Requested format is not available.\\n'); process.exit(1)"
            : "process.stdin.resume(); process.stdin.on('end', () => process.exit(1))";
        return spawn(process.execPath, ['-e', script], options);
    };
    const executeMetadata = async (args: string[], _timeout: number | undefined, includeStderr?: boolean) => {
        diagnosticArgs.push(args);
        diagnosticIncludedStderr = includeStderr === true;
        return 'format table';
    };
    const musicYtdlp = new MusicYtdlp([new SoundcloudMusicSource()], executeMetadata, processSpawner);
    const stream = musicYtdlp.createAudioStream('https://soundcloud.com/artist/track');

    await assert.rejects(stream.finished, /Requested format is not available/);

    assert.equal(diagnosticArgs.length, 1);
    assert.ok(diagnosticArgs[0].includes('--list-formats'));
    assert.ok(diagnosticArgs[0].includes('--verbose'));
    assert.ok(diagnosticArgs[0].includes('--js-runtimes'));
    assert.equal(diagnosticArgs[0][diagnosticArgs[0].indexOf('--js-runtimes') + 1], `node:${process.execPath}`);
    assert.ok(diagnosticIncludedStderr);
    assert.ok(diagnosticArgs[0].includes('https://soundcloud.com/artist/track'));
});
