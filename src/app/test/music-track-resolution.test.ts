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

const {
    default: MusicYtdlp,
    MusicTrackNotAllowedError,
    MusicTrackNotFoundError,
    MusicPlaylistNotSupportedError,
} = await import('../src/includes/music/music_ytdlp.ts');
const [{default: YoutubeMusicSource}, {default: SoundcloudMusicSource}] = await Promise.all([
    import('../src/includes/music/music_source_youtube.ts'),
    import('../src/includes/music/music_source_soundcloud.ts'),
]);
const {default: config} = await import('../src/includes/config.ts');

const soundCloudTrack = JSON.stringify({
    title: 'SoundCloud result',
    duration: 120,
    webpage_url: 'https://soundcloud.com/artist/track',
    extractor_key: 'Soundcloud',
});

function assertYoutubeMusicSearchUrl(search: string, query: string): void
{
    const url = new URL(search);
    assert.equal(url.hostname, 'music.youtube.com');
    assert.equal(url.pathname, '/search');
    assert.equal(url.searchParams.get('q'), query);
    assert.equal(url.searchParams.get('sp'), 'EgWKAQIIAWoKEAoQAxAEEAkQBQ==');
}

test('falls back to SoundCloud when YouTube has no playable result', async () => {
    const queries: string[] = [];
    const musicYtdlp = new MusicYtdlp([
        new YoutubeMusicSource(),
        new SoundcloudMusicSource(),
    ], async args => {
        const playlistItemsIndex = args.indexOf('--playlist-items');
        assert.ok(playlistItemsIndex >= 0);
        assert.equal(args[playlistItemsIndex + 1], '1');
        queries.push(args[args.length - 1]);
        return queries.length === 1 ? JSON.stringify({entries: []}) : soundCloudTrack;
    });
    const track = await musicYtdlp.resolveTrack('track name', ['youtube', 'soundcloud']);

    assert.equal(track.source, 'soundcloud');
    assert.equal(queries.length, 2);
    assertYoutubeMusicSearchUrl(queries[0], 'track name');
    assert.equal(queries[1], 'scsearch1:track name');
});

test('accepts YouTube Music tracks longer than seven minutes', async () => {
    const musicYtdlp = new MusicYtdlp([new YoutubeMusicSource()], async () => JSON.stringify({
        title: 'YouTube Music track',
        duration: 544,
        webpage_url: 'https://www.youtube.com/watch?v=track-id',
        extractor_key: 'YoutubeMusicSearch',
    }));

    const track = await musicYtdlp.resolveTrack('track name', ['youtube']);

    assert.equal(track.title, 'YouTube Music track');
    assert.equal(track.source, 'youtube');
    assert.equal(track.durationSeconds, 544);
    assert.equal(track.url, 'https://music.youtube.com/watch?v=track-id');
});

test('passes the configured cookies file to yt-dlp metadata requests', async () => {
    const originalCookiesFile = config.YTDLP_COOKIES_FILE;
    const args: string[][] = [];
    config.YTDLP_COOKIES_FILE = 'C:\\private\\youtube-cookies.txt';
    try {
        const musicYtdlp = new MusicYtdlp([new YoutubeMusicSource()], async requestArgs => {
            args.push(requestArgs);
            return JSON.stringify({
                title: 'Track',
                duration: 120,
                webpage_url: 'https://music.youtube.com/watch?v=track-id',
            });
        });

        await musicYtdlp.resolveTrack('https://music.youtube.com/watch?v=track-id', ['youtube']);
    } finally {
        config.YTDLP_COOKIES_FILE = originalCookiesFile;
    }

    assert.ok(args[0].includes('--cookies'));
    assert.equal(args[0][args[0].indexOf('--cookies') + 1], 'C:\\private\\youtube-cookies.txt');
    assert.ok(args[0].includes('--js-runtimes'));
    assert.equal(args[0][args[0].indexOf('--js-runtimes') + 1], `node:${process.execPath}`);
});

test('lists available formats when metadata resolution reports no matching format', async () => {
    const originalCookiesFile = config.YTDLP_COOKIES_FILE;
    const requests: string[][] = [];
    let diagnosticIncludedStderr = false;
    const metadataError = new Error('ERROR: [youtube] Requested format is not available.');
    config.YTDLP_COOKIES_FILE = 'C:\\private\\youtube-cookies.txt';
    const musicYtdlp = new MusicYtdlp([new YoutubeMusicSource()], async (args, _timeout, includeStderr) => {
        requests.push(args);
        if (args.includes('--dump-single-json')) throw metadataError;
        diagnosticIncludedStderr = includeStderr === true;
        return 'format table';
    });

    try {
        await assert.rejects(
            () => musicYtdlp.resolveTrack('https://music.youtube.com/watch?v=track-id', ['youtube']),
            error => error === metadataError
        );
    } finally {
        config.YTDLP_COOKIES_FILE = originalCookiesFile;
    }

    assert.equal(requests.length, 2);
    assert.ok(requests[1].includes('--list-formats'));
    assert.ok(requests[1].includes('--verbose'));
    assert.ok(requests[1].includes('--js-runtimes'));
    assert.equal(requests[1][requests[1].indexOf('--js-runtimes') + 1], `node:${process.execPath}`);
    assert.ok(diagnosticIncludedStderr);
    assert.ok(!requests[1].includes('--dump-single-json'));
    assert.equal(requests[1][requests[1].indexOf('--cookies') + 1], 'C:\\private\\youtube-cookies.txt');
    assert.equal(requests[1][requests[1].length - 1], 'https://music.youtube.com/watch?v=track-id');
});

test('resolves YouTube Music playlist entries without a duration limit', async () => {
    let metadataArgs: string[] = [];
    const musicYtdlp = new MusicYtdlp([new YoutubeMusicSource()], async args => {
        metadataArgs = args;
        return JSON.stringify({
            title: 'Playlist',
            entries: [
                {
                    title: 'Long song',
                    duration: 900,
                    url: 'https://music.youtube.com/watch?v=track-one',
                },
                {
                    title: 'Another song',
                    duration: 240,
                    webpage_url: 'https://www.youtube.com/watch?v=track-two',
                    extractor_key: 'YoutubeMusic',
                },
            ],
        });
    });

    const tracks = await musicYtdlp.resolveTracks(
        'https://music.youtube.com/playlist?list=PLplaylist-id',
        ['youtube']
    );

    assert.ok(metadataArgs.includes('--yes-playlist'));
    assert.ok(metadataArgs.includes('--flat-playlist'));
    assert.ok(!metadataArgs.includes('--no-playlist'));
    assert.ok(!metadataArgs.includes('--playlist-items'));
    assert.deepEqual(tracks.map(track => track.title), ['Long song', 'Another song']);
    assert.deepEqual(tracks.map(track => track.durationSeconds), [900, 240]);
    assert.deepEqual(tracks.map(track => track.url), [
        'https://music.youtube.com/watch?v=track-one',
        'https://music.youtube.com/watch?v=track-two',
    ]);
});

test('resolves SoundCloud playlist entries', async () => {
    const musicYtdlp = new MusicYtdlp([new SoundcloudMusicSource()], async args => {
        assert.ok(args.includes('--yes-playlist'));
        return JSON.stringify({
            entries: [{
                title: 'SoundCloud playlist track',
                duration: 720,
                webpage_url: 'https://soundcloud.com/artist/track',
                extractor_key: 'Soundcloud',
            }],
        });
    });

    const tracks = await musicYtdlp.resolveTracks(
        'https://soundcloud.com/artist/sets/playlist',
        ['soundcloud']
    );

    assert.equal(tracks.length, 1);
    assert.equal(tracks[0].source, 'soundcloud');
    assert.equal(tracks[0].durationSeconds, 720);
});

test('uses source artist metadata in the title instead of the search text', async () => {
    const musicYtdlp = new MusicYtdlp([new YoutubeMusicSource()], async () => JSON.stringify({
        title: 'Dias Atrás',
        artist: 'CPM 22',
        artists: ['CPM 22'],
        duration: 253,
        webpage_url: 'https://www.youtube.com/watch?v=track-id',
        extractor_key: 'YoutubeMusicSearch',
    }));

    const track = await musicYtdlp.resolveTrack('something entirely different', ['youtube']);

    assert.equal(track.title, 'CPM 22 - Dias Atrás');
});

test('rejects regular YouTube video pages without running yt-dlp', async () => {
    let metadataRequested = false;
    const musicYtdlp = new MusicYtdlp([new YoutubeMusicSource()], async () => {
        metadataRequested = true;
        return '';
    });

    await assert.rejects(
        () => musicYtdlp.resolveTrack('https://www.youtube.com/watch?v=video-id', ['youtube']),
        MusicTrackNotAllowedError
    );
    assert.equal(metadataRequested, false);
});

test('rejects YouTube Shorts results instead of falling back to SoundCloud', async () => {
    const queries: string[] = [];
    const musicYtdlp = new MusicYtdlp([
        new YoutubeMusicSource(),
        new SoundcloudMusicSource(),
    ], async args => {
        queries.push(args[args.length - 1]);
        return JSON.stringify({
            title: 'YouTube Short',
            duration: 120,
            webpage_url: 'https://www.youtube.com/shorts/video-id',
            extractor_key: 'YoutubeMusicSearch',
        });
    });

    await assert.rejects(
        () => musicYtdlp.resolveTrack('track name', ['youtube', 'soundcloud']),
        MusicTrackNotAllowedError
    );
    assert.equal(queries.length, 1);
    assertYoutubeMusicSearchUrl(queries[0], 'track name');
});

test('rejects livestreams', async t => {
    await t.test('livestream metadata', async () => {
        const musicYtdlp = new MusicYtdlp([new SoundcloudMusicSource()], async () => JSON.stringify({
            title: 'Live stream',
            webpage_url: 'https://soundcloud.com/artist/track',
            extractor_key: 'Soundcloud',
            is_live: true,
        }));

        await assert.rejects(
            () => musicYtdlp.resolveTrack('live stream', ['soundcloud']),
            MusicTrackNotAllowedError
        );
    });
});

test('rejects a playlist URL from a disabled source', async () => {
    const musicYtdlp = new MusicYtdlp([new YoutubeMusicSource()], async () => {
        throw new Error('yt-dlp should not be called for a disabled source');
    });

    await assert.rejects(
        () => musicYtdlp.resolveTracks('https://music.youtube.com/playlist?list=PLplaylist-id', []),
        MusicTrackNotFoundError
    );
});

test('rejects YouTube Music radio playlists unsupported by yt-dlp', async () => {
    let metadataRequested = false;
    const musicYtdlp = new MusicYtdlp([new YoutubeMusicSource()], async () => {
        metadataRequested = true;
        return '';
    });

    await assert.rejects(
        () => musicYtdlp.resolveTracks('https://music.youtube.com/playlist?list=RDATG02zs97E', ['youtube']),
        MusicPlaylistNotSupportedError
    );
    assert.equal(metadataRequested, false);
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
    assert.equal(queries.length, 1);
    assertYoutubeMusicSearchUrl(queries[0], 'track name');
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
