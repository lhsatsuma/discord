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

import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
    AudioPlayerStatus,
    StreamType,
    VoiceConnectionStatus,
    createAudioPlayer,
    createAudioResource,
    entersState,
    joinVoiceChannel,
    type AudioPlayer,
    type VoiceConnection,
} from '@discordjs/voice';
import type {Guild, VoiceBasedChannel} from 'discord.js';
import log from '#includes/log.ts';
import model_music_queue from '#models/music_queue.ts';
import model_music_queue_songs from '#models/music_queue_songs.ts';
import type {musicQueueSong} from '#models/music_queue_songs.ts';

type MusicSource = 'youtube' | 'soundcloud';
type ResolvedTrack = {title: string; source: MusicSource; url: string; durationSeconds: number};
type PlaybackSession = {
    guildId: string;
    queueId: string;
    connection: VoiceConnection;
    player: AudioPlayer;
    currentSong: musicQueueSong | null;
    pump?: Promise<void>;
    restartRequested: boolean;
    disconnectTimeout?: NodeJS.Timeout;
};

type YtDlpInfo = {
    title?: unknown;
    duration?: unknown;
    webpage_url?: unknown;
    extractor_key?: unknown;
    entries?: unknown;
};

export class MusicTrackNotFoundError extends Error {}

const ALLOWED_HOSTS: Record<MusicSource, string[]> = {
    youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtu.be'],
    soundcloud: ['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com'],
};

class MusicToolError extends Error {}

function runYtDlp(args: string[], timeoutMs = 180_000): Promise<string>
{
    return new Promise((resolve, reject) => {
        const child = spawn('yt-dlp', args, {windowsHide: true});
        let stdout = '';
        let stderr = '';
        const timeout = setTimeout(() => child.kill(), timeoutMs);

        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => {
            stdout += chunk;
            if (stdout.length > 2_000_000) child.kill();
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
            if (code === 0) {
                resolve(stdout.trim());
            } else {
                reject(new Error(stderr.trim() || `yt-dlp exited with status ${code}.`));
            }
        });
    });
}

function sourceForUrl(search: string): MusicSource | null
{
    try {
        const url = new URL(search);
        return (Object.keys(ALLOWED_HOSTS) as MusicSource[]).find(source =>
            ALLOWED_HOSTS[source].includes(url.hostname.toLowerCase())
        ) ?? null;
    } catch {
        return null;
    }
}

function parseTrackInfo(output: string, defaultSource: MusicSource): ResolvedTrack
{
    let info: YtDlpInfo;
    try {
        info = JSON.parse(output) as YtDlpInfo;
    } catch {
        throw new MusicTrackNotFoundError('yt-dlp did not return valid track information.');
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
    const source: MusicSource = extractor.includes('soundcloud') ? 'soundcloud' : defaultSource;
    return {title, source, url, durationSeconds: Math.floor(durationSeconds)};
}

async function resolveTrack(search: string, sources: MusicSource[]): Promise<ResolvedTrack>
{
    const directSource = sourceForUrl(search);
    if (/^https?:\/\//i.test(search)) {
        if (!directSource || !sources.includes(directSource)) {
            throw new MusicTrackNotFoundError('That link is not from an enabled music source.');
        }
        try {
            return parseTrackInfo(await runYtDlp([
                '--dump-single-json', '--no-playlist', '--no-warnings', search,
            ]), directSource);
        } catch (error) {
            if (error instanceof MusicToolError) throw error;
            throw new MusicTrackNotFoundError('No playable song was found at that link.');
        }
    }

    if (sources.includes('youtube')) {
        try {
            return parseTrackInfo(await runYtDlp([
                '--dump-single-json', '--no-playlist', '--no-warnings', `ytsearch1:${search}`,
            ]), 'youtube');
        } catch (error) {
            if (error instanceof MusicToolError || !sources.includes('soundcloud')) throw error;
        }
    }
    if (sources.includes('soundcloud')) {
        try {
            return parseTrackInfo(await runYtDlp([
                '--dump-single-json', '--no-playlist', '--no-warnings', `scsearch1:${search}`,
            ]), 'soundcloud');
        } catch (error) {
            if (error instanceof MusicToolError) throw error;
            if (error instanceof MusicTrackNotFoundError) throw error;
            throw new MusicTrackNotFoundError('No matching track was found.');
        }
    }
    throw new MusicTrackNotFoundError('No matching track was found.');
}

async function downloadTrack(queueId: string, songId: string, url: string): Promise<string>
{
    const directory = path.join(process.cwd(), 'tmp', 'musics', queueId);
    await fs.mkdir(directory, {recursive: true});
    const outputTemplate = path.join(directory, `${songId}.%(ext)s`);
    try {
        await runYtDlp([
            '--no-playlist',
            '--no-progress',
            '--no-warnings',
            '--extract-audio',
            '--audio-format', 'mp3',
            '--audio-quality', '5',
            '--output', outputTemplate,
            url,
        ]);

        const files = await fs.readdir(directory);
        const fileName = files.find(file => file.startsWith(`${songId}.`) && !file.endsWith('.part'));
        if (!fileName) throw new Error('yt-dlp finished without producing an audio file.');
        return path.join(directory, fileName);
    } catch (error) {
        const files = await fs.readdir(directory).catch(readError => {
            log.warning(`Could not inspect temporary music files in ${directory}: ${readError}`);
            return [];
        });
        for (const file of files.filter(name => name.startsWith(`${songId}.`))) {
            const filePath = path.join(directory, file);
            await fs.unlink(filePath).catch(cleanupError => {
                log.warning(`Could not remove incomplete music file ${filePath}: ${cleanupError}`);
            });
        }
        throw error;
    }
}

async function removeMusicFile(filePath: string, reason: string): Promise<void>
{
    for (let attempt = 0; attempt < 10; attempt++) {
        try {
            await fs.unlink(filePath);
            return;
        } catch (error) {
            const errorCode = error instanceof Error && 'code' in error ? error.code : null;
            if (errorCode === 'ENOENT') return;
            if ((errorCode === 'EBUSY' || errorCode === 'EPERM') && attempt < 9) {
                await new Promise(resolve => setTimeout(resolve, 100));
                continue;
            }
            log.warning(`Could not ${reason} ${filePath}: ${error}`);
            return;
        }
    }
}

function isWithinQueueDirectory(queueId: string, filePath: string): boolean
{
    const directory = path.resolve(process.cwd(), 'tmp', 'musics', queueId) + path.sep;
    return path.resolve(filePath).startsWith(directory);
}

function isConnectionDestroyed(connection: VoiceConnection): boolean
{
    return connection.state.status === VoiceConnectionStatus.Destroyed;
}

class MusicPlayer
{
    private readonly sessions = new Map<string, PlaybackSession>();
    private readonly enqueueTails = new Map<string, Promise<void>>();

    async join(guild: Guild, channel: VoiceBasedChannel): Promise<boolean>
    {
        if (this.sessions.has(guild.id)) return false;
        const queue = await new model_music_queue().getOrCreateForServer(guild.id);
        if (!queue) throw new Error('Could not load the server music queue.');

        const connection = joinVoiceChannel({
            channelId: channel.id,
            guildId: guild.id,
            adapterCreator: guild.voiceAdapterCreator,
            selfDeaf: true,
        });
        const player = createAudioPlayer();
        const session: PlaybackSession = {
            guildId: guild.id,
            queueId: queue.id,
            connection,
            player,
            currentSong: null,
            restartRequested: false,
        };
        this.sessions.set(guild.id, session);
        connection.subscribe(player);
        connection.once(VoiceConnectionStatus.Destroyed, () => {
            clearTimeout(session.disconnectTimeout);
            player.stop(true);
            this.sessions.delete(guild.id);
        });
        connection.on('stateChange', (_oldState, newState) => {
            if (newState.status === VoiceConnectionStatus.Disconnected) {
                clearTimeout(session.disconnectTimeout);
                session.disconnectTimeout = setTimeout(() => {
                    if (connection.state.status === VoiceConnectionStatus.Disconnected) connection.destroy();
                }, 5_000);
            } else {
                clearTimeout(session.disconnectTimeout);
                session.disconnectTimeout = undefined;
            }
        });

        try {
            await entersState(connection, VoiceConnectionStatus.Ready, 30_000);
        } catch (error) {
            connection.destroy();
            this.sessions.delete(guild.id);
            throw new Error(`Could not join the voice channel: ${error}`);
        }
        this.startPlayback(session);
        return true;
    }

    hasSession(guildId: string): boolean
    {
        return this.sessions.has(guildId);
    }

    async queueTrack(guildId: string, query: string, sources: MusicSource[]): Promise<musicQueueSong>
    {
        return this.withQueueLock(guildId, async () => {
            const session = this.sessions.get(guildId);
            if (!session) throw new Error('Join a voice channel with /music join before playing a song.');
            const track = await resolveTrack(query, sources);
            const songModel = new model_music_queue_songs();
            const queueNumber = await songModel.nextQueueNumber(session.queueId);
            if (queueNumber === false) throw new Error('Could not determine the next queue position.');

            const songId = randomUUID();
            const filePath = await downloadTrack(session.queueId, songId, track.url);
            const created = await songModel.addSong({
                id: songId,
                queue_id: session.queueId,
                title: track.title,
                source: track.source,
                source_url: track.url,
                duration_seconds: track.durationSeconds,
                queue_number: queueNumber,
                file_path: filePath,
            });
            if (!created) {
                await removeMusicFile(filePath, 'remove unqueued music file');
                throw new Error('Could not save the song to the queue.');
            }

            this.startPlayback(session);
            return created;
        });
    }

    private async withQueueLock<T>(guildId: string, action: () => Promise<T>): Promise<T>
    {
        const previous = this.enqueueTails.get(guildId) ?? Promise.resolve();
        let release!: () => void;
        const gate = new Promise<void>(resolve => { release = resolve; });
        const tail = previous.then(() => gate);
        this.enqueueTails.set(guildId, tail);
        await previous;
        try {
            return await action();
        } finally {
            release();
            if (this.enqueueTails.get(guildId) === tail) this.enqueueTails.delete(guildId);
        }
    }

    async listQueue(guildId: string): Promise<{queueId: string; songs: musicQueueSong[]} | null>
    {
        const queue = await new model_music_queue().getOrCreateForServer(guildId);
        if (!queue) throw new Error('Could not load the server music queue.');
        const songs = await new model_music_queue_songs().listForQueue(queue.id, false);
        if (songs === false) throw new Error('Could not load the server music queue.');
        return {queueId: queue.id, songs};
    }

    async skip(guildId: string): Promise<boolean>
    {
        const session = this.sessions.get(guildId);
        if (!session) return false;

        if (session.currentSong) {
            if (!await new model_music_queue_songs().markSkipped(session.currentSong)) {
                throw new Error('Could not mark the current song as skipped.');
            }
            session.currentSong = {...session.currentSong, skipped: true, file_path: null};
        } else {
            return false;
        }
        session.player.stop(true);
        return true;
    }

    private startPlayback(session: PlaybackSession): void
    {
        if (session.pump) {
            session.restartRequested = true;
            return;
        }
        const pump = this.runPlayback(session)
            .catch(error => {
                log.warning(`Music playback failed for server ${session.guildId}: ${error}`);
            })
            .finally(() => {
                if (session.pump === pump) session.pump = undefined;
                if (session.restartRequested && session.connection.state.status !== VoiceConnectionStatus.Destroyed) {
                    session.restartRequested = false;
                    this.startPlayback(session);
                }
            });
        session.pump = pump;
    }

    private async runPlayback(session: PlaybackSession): Promise<void>
    {
        const songModel = new model_music_queue_songs();
        while (!isConnectionDestroyed(session.connection)) {
            const songs = await songModel.listForQueue(session.queueId, false);
            if (songs === false) throw new Error('Could not load the server music queue.');
            if (!songs.length) return;

            const song = songs[0];
            session.currentSong = song;
            let filePath: string | null = null;

            try {
                filePath = song.file_path;
                if (!filePath || !isWithinQueueDirectory(session.queueId, filePath)) {
                    filePath = await downloadTrack(session.queueId, song.id, song.source_url);
                    if (session.currentSong?.skipped || song.skipped) {
                        await removeMusicFile(filePath, 'remove skipped music file');
                        continue;
                    }
                    if (!await songModel.updateFilePath(song, filePath)) {
                        throw new Error(`Could not save the temporary file path for song ${song.id}.`);
                    }
                } else {
                    await fs.access(filePath);
                }

                if (session.currentSong?.skipped || song.skipped) {
                    await removeMusicFile(filePath, 'remove skipped music file');
                    if (!await songModel.clearFilePath(song)) {
                        log.warning(`Could not clear the temporary file path for skipped song ${song.id}.`);
                    }
                    continue;
                }
                await this.playFile(session, filePath);

                if (isConnectionDestroyed(session.connection)) return;
                if (session.currentSong?.skipped || song.skipped) {
                    await removeMusicFile(filePath, 'remove skipped music file');
                    continue;
                }
                if (!await songModel.markPlayed(song)) {
                    throw new Error(`Could not mark song ${song.id} as played.`);
                }
                await removeMusicFile(filePath, 'remove played music file');
            } catch (error) {
                if (session.currentSong?.skipped) {
                    if (filePath) await removeMusicFile(filePath, 'remove skipped music file');
                    continue;
                }
                log.warning(`Could not play music queue song ${song.id} in server ${session.guildId}: ${error}`);
                if (!await songModel.markSkipped(song)) {
                    throw new Error(`Could not mark failed song ${song.id} as skipped.`);
                }
                if (filePath) await removeMusicFile(filePath, 'remove failed music file');
            } finally {
                session.currentSong = null;
            }
        }
    }

    private playFile(session: PlaybackSession, filePath: string): Promise<void>
    {
        const resource = createAudioResource(filePath, {inputType: StreamType.Arbitrary});
        return new Promise((resolve, reject) => {
            const onIdle = () => {
                session.player.off('error', onError);
                resolve();
            };
            const onError = (error: Error) => {
                session.player.off(AudioPlayerStatus.Idle, onIdle);
                reject(error);
            };
            session.player.once(AudioPlayerStatus.Idle, onIdle);
            session.player.once('error', onError);
            session.player.play(resource);
        });
    }
}

export const musicPlayer = new MusicPlayer();
