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
import config from '#includes/config.ts';
import log from '#includes/log.ts';

type YtDlpInfo = {
    title?: unknown;
    artist?: unknown;
    artists?: unknown;
    creator?: unknown;
    uploader?: unknown;
    duration?: unknown;
    webpage_url?: unknown;
    url?: unknown;
    extractor_key?: unknown;
    entries?: unknown;
    is_live?: unknown;
    live_status?: unknown;
};
type ChildProcessResult = {code: number | null; error: Error | null};
type MetadataExecutor = (args: string[], timeoutMs?: number, includeStderr?: boolean) => Promise<string>;
export type ProcessSpawner = typeof spawn;

export type MusicAudioStream = {
    output: Readable;
    finished: Promise<void>;
    cancel: () => void;
};

export class MusicTrackNotFoundError extends Error {}
export class MusicTrackNotAllowedError extends Error {}
export class MusicPlaylistNotSupportedError extends Error {}
export class MusicAuthenticationRequiredError extends Error {}
export class MusicToolError extends Error {}

function getYtDlpCookieArgs(): string[]
{
    const cookieFile = config.YTDLP_COOKIES_FILE.trim();
    return cookieFile ? ['--cookies', cookieFile] : [];
}

function getYtDlpRuntimeArgs(): string[]
{
    return ['--js-runtimes', `node:${process.execPath}`];
}

function getSafeUrlLabel(url: string): string
{
    try {
        const parsed = new URL(url);
        const videoId = parsed.searchParams.get('v');
        return videoId
            ? `${parsed.origin}${parsed.pathname} (v=${videoId})`
            : `${parsed.origin}${parsed.pathname}`;
    } catch {
        return 'unknown URL';
    }
}

function redactCookiesPath(output: string): string
{
    const cookieFile = config.YTDLP_COOKIES_FILE.trim();
    return cookieFile ? output.split(cookieFile).join('[redacted cookies path]') : output;
}

function createYtDlpError(message: string): Error
{
    if (/sign in to confirm.{0,80}not a bot/i.test(message)) {
        return new MusicAuthenticationRequiredError(message);
    }
    return new MusicToolError(message);
}

function runYtDlp(args: string[], timeoutMs = 180_000, includeStderr = false): Promise<string>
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
                const output = includeStderr ? `${stdout.trim()}\n${stderr.trim()}` : stdout.trim();
                resolve(output.trim());
            } else {
                reject(createYtDlpError(stderr.trim() || `yt-dlp exited with status ${code}.`));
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
    if (result.code !== 0) {
        const message = stderr.trim() || `${name} exited with status ${result.code}.`;
        return name === 'yt-dlp' ? createYtDlpError(message) : new MusicToolError(message);
    }
    return null;
}

function getArtist(info: YtDlpInfo): string
{
    if (typeof info.artist === 'string' && info.artist.trim()) return info.artist.trim();
    if (Array.isArray(info.artists)) {
        const artists = info.artists.filter((artist): artist is string => typeof artist === 'string' && Boolean(artist.trim()));
        if (artists.length) return artists.map(artist => artist.trim()).join(', ');
    }
    if (typeof info.creator === 'string' && info.creator.trim()) return info.creator.trim();
    return typeof info.uploader === 'string' ? info.uploader.trim() : '';
}

function getDisplayTitle(info: YtDlpInfo): string
{
    const title = typeof info.title === 'string' ? info.title.trim() : '';
    if (!title) return '';

    const artist = getArtist(info);
    if (!artist) return title;

    const normalizedTitle = title.toLocaleLowerCase();
    const normalizedArtist = artist.toLocaleLowerCase();
    const alreadyIncludesArtist = normalizedTitle === normalizedArtist
        || [' - ', ' – ', ' — ', ': '].some(separator => normalizedTitle.startsWith(`${normalizedArtist}${separator}`));

    return alreadyIncludesArtist ? title : `${artist} - ${title}`;
}

function parseTrackInfo(output: string, defaultSource: MusicSource, sources: MusicSource[]): ResolvedMusicTrack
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

    const liveStatus = typeof info.live_status === 'string' ? info.live_status.toLowerCase() : '';
    if (info.is_live === true || ['is_live', 'is_upcoming', 'was_live', 'post_live'].includes(liveStatus)) {
        throw new MusicTrackNotAllowedError('Livestreams are not allowed.');
    }

    const title = getDisplayTitle(info);
    const url = typeof info.webpage_url === 'string' ? info.webpage_url : '';
    const durationSeconds = Number(info.duration);
    if (!title || !url) {
        throw new MusicTrackNotFoundError('The selected item is not a playable song.');
    }

    let webpageUrl: URL;
    try {
        webpageUrl = new URL(url);
    } catch {
        throw new MusicTrackNotFoundError('The selected item has no valid track URL.');
    }

    const extractor = typeof info.extractor_key === 'string' ? info.extractor_key.toLowerCase() : '';
    const sourceId: MusicSourceId = extractor.includes('soundcloud') ? 'soundcloud' : defaultSource.id;
    const source = sources.find(candidate => candidate.id === sourceId);
    const trackUrl = source?.normalizeTrackUrl(webpageUrl);
    if (!trackUrl) {
        throw new MusicTrackNotAllowedError('Only YouTube Music and SoundCloud tracks are allowed.');
    }
    if (!Number.isFinite(durationSeconds) || durationSeconds < 1) {
        throw new MusicTrackNotFoundError('The selected item has no playable duration.');
    }
    return {title, source: sourceId, url: trackUrl, durationSeconds: Math.floor(durationSeconds)};
}

function parsePlaylistTracks(output: string, source: MusicSource, sources: MusicSource[]): ResolvedMusicTrack[]
{
    let playlist: YtDlpInfo;
    try {
        playlist = JSON.parse(output) as YtDlpInfo;
    } catch {
        throw new MusicToolError('yt-dlp did not return valid playlist information.');
    }

    if (!Array.isArray(playlist.entries)) {
        throw new MusicTrackNotFoundError('The provided link is not a playable playlist.');
    }

    const tracks: ResolvedMusicTrack[] = [];
    for (const entry of playlist.entries) {
        if (typeof entry !== 'object' || entry === null) continue;
        try {
            const info = entry as YtDlpInfo;
            const webpageUrl = typeof info.webpage_url === 'string'
                ? info.webpage_url
                : typeof info.url === 'string' ? info.url : '';
            tracks.push(parseTrackInfo(JSON.stringify({...info, webpage_url: webpageUrl}), source, sources));
        } catch (error) {
            if (error instanceof MusicTrackNotAllowedError || error instanceof MusicTrackNotFoundError) continue;
            throw error;
        }
    }
    if (!tracks.length) {
        throw new MusicTrackNotFoundError('The playlist has no playable songs.');
    }
    return tracks;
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
            if (!source.supportsUrl(inputUrl)) {
                throw new MusicTrackNotAllowedError('YouTube video pages, livestreams, and Shorts are not allowed.');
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

    async resolveTracks(search: string, enabledSources: MusicSourceId[]): Promise<ResolvedMusicTrack[]>
    {
        const inputUrl = this.parseUrl(search);
        if (inputUrl) {
            const source = this.sources.find(candidate => candidate.matchesUrl(inputUrl));
            if (source?.supportsPlaylistUrl(inputUrl)) {
                if (source.isPlaylistUrlUnsupported(inputUrl)) {
                    throw new MusicPlaylistNotSupportedError('YouTube Music radio playlists are not supported.');
                }
                if (!enabledSources.includes(source.id)) {
                    throw new MusicTrackNotFoundError('That link is not from an enabled music source.');
                }
                return this.getPlaylistTracks(search, source);
            }
        }
        return [await this.resolveTrack(search, enabledSources)];
    }

    createAudioStream(url: string): MusicAudioStream
    {
        const ytDlp = this.spawnProcess('yt-dlp', [
            '--no-playlist',
            '--no-progress',
            '--no-warnings',
            ...getYtDlpRuntimeArgs(),
            ...getYtDlpCookieArgs(),
            '--format', 'bestaudio[abr<=128]/bestaudio/best',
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
        const finished = Promise.all([ytDlpExit, ffmpegExit]).then(async ([ytDlpResult, ffmpegResult]) => {
            if (cancelled) return;
            const error = processFailure('yt-dlp', ytDlpResult, ytDlpStderr)
                ?? processFailure('ffmpeg', ffmpegResult, ffmpegStderr);
            if (error) {
                if (/requested format is not available/i.test(ytDlpStderr)) {
                    await this.logAvailableFormats(url);
                }
                throw error;
            }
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
        const output = await this.executeMetadataWithDiagnostics([
            '--dump-single-json',
            '--no-playlist',
            '--playlist-items',
            '1',
            '--no-warnings',
            ...getYtDlpRuntimeArgs(),
            ...getYtDlpCookieArgs(),
            input,
        ]);
        return parseTrackInfo(output, source, this.sources);
    }

    private async getPlaylistTracks(input: string, source: MusicSource): Promise<ResolvedMusicTrack[]>
    {
        const output = await this.executeMetadataWithDiagnostics([
            '--dump-single-json',
            '--flat-playlist',
            '--no-warnings',
            '--yes-playlist',
            ...getYtDlpRuntimeArgs(),
            ...getYtDlpCookieArgs(),
            input,
        ]);
        return parsePlaylistTracks(output, source, this.sources);
    }

    private async executeMetadataWithDiagnostics(args: string[]): Promise<string>
    {
        try {
            return await this.executeMetadata(args);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const input = args[args.length - 1];
            if (input && /requested format is not available/i.test(message)) {
                await this.logAvailableFormats(input);
            }
            throw error;
        }
    }

    private async logAvailableFormats(url: string): Promise<void>
    {
        const urlLabel = getSafeUrlLabel(url);
        const cookies = config.YTDLP_COOKIES_FILE.trim() ? 'configured' : 'not configured';
        log.warning(`yt-dlp could not select a format for ${urlLabel} (cookies ${cookies}); requesting available formats for diagnosis.`);
        try {
            const formats = await this.executeMetadata([
                '--verbose',
                '--list-formats',
                '--no-playlist',
                ...getYtDlpRuntimeArgs(),
                ...getYtDlpCookieArgs(),
                url,
            ], 30_000, true);
            log.warning(`Available yt-dlp formats for ${urlLabel}:\n${redactCookiesPath(formats).slice(0, 12_000) || '(no formats returned)'}`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            log.warning(`Could not retrieve yt-dlp formats for ${urlLabel}: ${redactCookiesPath(message).slice(0, 12_000)}`);
        }
    }
}
