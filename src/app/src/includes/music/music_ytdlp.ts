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

import {spawn, type ChildProcessWithoutNullStreams} from 'node:child_process';
import type {Readable} from 'node:stream';
import type {MusicSource, MusicSourceId, ResolvedMusicTrack} from '#includes/music/music_source.ts';

type YtDlpInfo = {
    title?: unknown;
    duration?: unknown;
    webpage_url?: unknown;
    extractor_key?: unknown;
    entries?: unknown;
};
type ChildProcessResult = {code: number | null; error: Error | null};
type MetadataExecutor = (args: string[], timeoutMs?: number) => Promise<string>;
export type ProcessSpawner = typeof spawn;

export type MusicAudioStream = {
    output: Readable;
    finished: Promise<void>;
    cancel: () => void;
};

export class MusicTrackNotFoundError extends Error {}
export class MusicToolError extends Error {}

function runYtDlp(args: string[], timeoutMs = 180_000): Promise<string>
{
    return new Promise((resolve, reject) => {
        const child = spawn('yt-dlp', args, {windowsHide: true});
        let stdout = '';
        let stderr = '';
        let outputTooLarge = false;
        const timeout = setTimeout(() => child.kill(), timeoutMs);

        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => {
            stdout += chunk;
            if (stdout.length > 2_000_000) {
                outputTooLarge = true;
                child.kill();
            }
        });
        child.stderr.on('data', (chunk: string) => {
            stderr = (stderr + chunk).slice(-8_000);
        });
        child.once('error', error => {
            clearTimeout(timeout);
            reject(new MusicToolError(`Could not start yt-dlp: ${error.message}`));
        });
        child.once('close', code => {
            clearTimeout(timeout);
            if (outputTooLarge) {
                reject(new MusicToolError('yt-dlp returned too much track information.'));
            } else if (code === 0) {
                resolve(stdout.trim());
            } else {
                reject(new MusicToolError(stderr.trim() || `yt-dlp exited with status ${code}.`));
            }
        });
    });
}

function waitForChild(child: ChildProcessWithoutNullStreams): Promise<ChildProcessResult>
{
    let processError: Error | null = null;
    child.once('error', error => { processError = error; });
    return new Promise(resolve => {
        child.once('close', code => resolve({code, error: processError}));
    });
}

function processFailure(name: string, result: ChildProcessResult, stderr: string): Error | null
{
    if (result.error) return new MusicToolError(`Could not start ${name}: ${result.error.message}`);
    if (result.code !== 0) return new MusicToolError(stderr.trim() || `${name} exited with status ${result.code}.`);
    return null;
}

function parseTrackInfo(output: string, defaultSource: MusicSourceId): ResolvedMusicTrack
{
    let info: YtDlpInfo;
    try {
        info = JSON.parse(output) as YtDlpInfo;
    } catch {
        throw new MusicToolError('yt-dlp did not return valid track information.');
    }

    if (Array.isArray(info.entries)) {
        info = info.entries.find((entry): entry is YtDlpInfo => typeof entry === 'object' && entry !== null) ?? {};
    }

    const title = typeof info.title === 'string' ? info.title.trim() : '';
    const url = typeof info.webpage_url === 'string' ? info.webpage_url : '';
    const durationSeconds = Number(info.duration);
    if (!title || !url || !Number.isFinite(durationSeconds) || durationSeconds < 1) {
        throw new MusicTrackNotFoundError('The selected item is not a playable song.');
    }

    const extractor = typeof info.extractor_key === 'string' ? info.extractor_key.toLowerCase() : '';
    const source: MusicSourceId = extractor.includes('soundcloud') ? 'soundcloud' : defaultSource;
    return {title, source, url, durationSeconds: Math.floor(durationSeconds)};
}

export default class MusicYtdlp
{
    private readonly sources: MusicSource[];
    private readonly executeMetadata: MetadataExecutor;
    private readonly spawnProcess: ProcessSpawner;

    constructor(
        sources: MusicSource[],
        executeMetadata: MetadataExecutor = runYtDlp,
        spawnProcess: ProcessSpawner = spawn
    )
    {
        this.sources = sources;
        this.executeMetadata = executeMetadata;
        this.spawnProcess = spawnProcess;
    }

    async resolveTrack(search: string, enabledSources: MusicSourceId[]): Promise<ResolvedMusicTrack>
    {
        const inputUrl = this.parseUrl(search);
        if (inputUrl) {
            const source = this.sources.find(candidate => candidate.matchesUrl(inputUrl));
            if (!source || !enabledSources.includes(source.id)) {
                throw new MusicTrackNotFoundError('That link is not from an enabled music source.');
            }
            return this.getTrack(search, source);
        }

        for (const source of this.sources) {
            if (!enabledSources.includes(source.id)) continue;
            try {
                return await this.getTrack(source.searchQuery(search), source);
            } catch (error) {
                if (!(error instanceof MusicTrackNotFoundError)) throw error;
            }
        }
        throw new MusicTrackNotFoundError('No matching track was found.');
    }

    createAudioStream(url: string): MusicAudioStream
    {
        const ytDlp = this.spawnProcess('yt-dlp', [
            '--no-playlist',
            '--no-progress',
            '--no-warnings',
            '--format', 'bestaudio[abr<=128]',
            '--output', '-',
            url,
        ], {windowsHide: true});
        const ffmpeg = this.spawnProcess('ffmpeg', [
            '-hide_banner',
            '-loglevel', 'error',
            '-i', 'pipe:0',
            '-vn',
            '-f', 's16le',
            '-ar', '48000',
            '-ac', '2',
            'pipe:1',
        ], {windowsHide: true});

        let ytDlpStderr = '';
        let ffmpegStderr = '';
        ytDlp.stderr.setEncoding('utf8');
        ffmpeg.stderr.setEncoding('utf8');
        ytDlp.stderr.on('data', (chunk: string) => {
            ytDlpStderr = (ytDlpStderr + chunk).slice(-8_000);
        });
        ffmpeg.stderr.on('data', (chunk: string) => {
            ffmpegStderr = (ffmpegStderr + chunk).slice(-8_000);
        });
        ytDlp.stdout.on('error', error => {
            ytDlpStderr = (ytDlpStderr + error.message).slice(-8_000);
        });
        ffmpeg.stdin.on('error', error => {
            ffmpegStderr = (ffmpegStderr + error.message).slice(-8_000);
        });

        const ytDlpExit = waitForChild(ytDlp);
        const ffmpegExit = waitForChild(ffmpeg);
        ytDlp.stdout.pipe(ffmpeg.stdin);

        let cancelled = false;
        let terminated = false;
        const terminate = () => {
            if (terminated) return;
            terminated = true;
            ytDlp.stdout.unpipe(ffmpeg.stdin);
            if (ytDlp.exitCode === null && ytDlp.signalCode === null) ytDlp.kill();
            if (ffmpeg.exitCode === null && ffmpeg.signalCode === null) ffmpeg.kill();
        };
        const finished = Promise.all([ytDlpExit, ffmpegExit]).then(([ytDlpResult, ffmpegResult]) => {
            if (cancelled) return;
            const error = processFailure('yt-dlp', ytDlpResult, ytDlpStderr)
                ?? processFailure('ffmpeg', ffmpegResult, ffmpegStderr);
            if (error) throw error;
        });
        void finished.catch(() => undefined);

        return {
            output: ffmpeg.stdout,
            finished,
            cancel: () => {
                cancelled = true;
                terminate();
            },
        };
    }

    private parseUrl(input: string): URL | null
    {
        if (!/^https?:\/\//i.test(input)) return null;
        try {
            return new URL(input);
        } catch {
            throw new MusicTrackNotFoundError('The provided link is not valid.');
        }
    }

    private async getTrack(input: string, source: MusicSource): Promise<ResolvedMusicTrack>
    {
        const output = await this.executeMetadata([
            '--dump-single-json',
            '--no-playlist',
            '--no-warnings',
            input,
        ]);
        return parseTrackInfo(output, source.id);
    }
}
