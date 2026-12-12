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
import fs from 'node:fs/promises';
import path from 'node:path';
import {
    AudioPlayerStatus,
    StreamType,
    VoiceConnectionStatus,
    createAudioPlayer,
    createAudioResource,
    type AudioPlayer,
    type VoiceConnection,
} from '@discordjs/voice';
import type {Guild, VoiceBasedChannel} from 'discord.js';
import log from '#includes/log.ts';
import lang from '#includes/lang.ts';
import MusicPlayer from '#includes/music/music_player.ts';
import MusicYtdlp, {type MusicAudioStream} from '#includes/music/music_ytdlp.ts';
import type {MusicSourceId, ResolvedMusicTrack} from '#includes/music/music_source.ts';
import model_music_queue from '#models/music_queue.ts';
import model_music_queue_songs from '#models/music_queue_songs.ts';
import type {musicQueueSong} from '#models/music_queue_songs.ts';

const DEFAULT_MUSIC_VOLUME = 0.5;

type PlaybackSession = {
    guildId: string;
    guild: Guild;
    queueId: string;
    announcementChannelId: string | null;
    connection: VoiceConnection;
    player: AudioPlayer;
    currentSong: musicQueueSong | null;
    activeStream: MusicAudioStream | null;
    pump?: Promise<void>;
    restartRequested: boolean;
};

async function removeMusicFile(filePath: string): Promise<void>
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
            log.warning(`Could not remove legacy music file ${filePath}: ${error}`);
            return;
        }
    }
}

async function clearLegacyMusicFiles(queueId: string): Promise<void>
{
    const directory = path.resolve(process.cwd(), 'tmp', 'musics', queueId);
    const files = await fs.readdir(directory, {withFileTypes: true}).catch(error => {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return [];
        log.warning(`Could not inspect legacy music files in ${directory}: ${error}`);
        return [];
    });
    for (const file of files) {
        if (!file.isFile() && !file.isSymbolicLink()) continue;
        await removeMusicFile(path.join(directory, file.name));
    }
}

function isConnectionDestroyed(connection: VoiceConnection): boolean
{
    return connection.state.status === VoiceConnectionStatus.Destroyed;
}

export default class MusicPlaybackCoordinator
{
    private readonly sessions = new Map<string, PlaybackSession>();
    private readonly enqueueTails = new Map<string, Promise<void>>();
    private readonly musicPlayer: MusicPlayer;
    private readonly musicYtdlp: MusicYtdlp;

    constructor(musicPlayer: MusicPlayer, musicYtdlp: MusicYtdlp)
    {
        this.musicPlayer = musicPlayer;
        this.musicYtdlp = musicYtdlp;
    }

    async join(guild: Guild, channel: VoiceBasedChannel): Promise<boolean>
    {
        if (this.sessions.has(guild.id)) return false;
        const connection = await this.musicPlayer.join(guild, channel);
        if (!connection) return false;

        try {
            const queue = await new model_music_queue().createFreshForServer(guild.id);
            if (!queue) throw new Error('Could not create a fresh server music queue.');
            if (queue.previousQueueId) await clearLegacyMusicFiles(queue.previousQueueId);
            if (isConnectionDestroyed(connection)) throw new Error('Voice connection closed before queue creation.');

            const session: PlaybackSession = {
                guildId: guild.id,
                guild,
                queueId: queue.id,
                announcementChannelId: null,
                connection,
                player: createAudioPlayer(),
                currentSong: null,
                activeStream: null,
                restartRequested: false,
            };
            this.sessions.set(guild.id, session);
            connection.once(VoiceConnectionStatus.Destroyed, () => {
                session.activeStream?.cancel();
                session.player.stop(true);
                if (this.sessions.get(guild.id) === session) this.sessions.delete(guild.id);
            });
            if (isConnectionDestroyed(connection)) {
                session.player.stop(true);
                this.sessions.delete(guild.id);
                throw new Error('Voice connection closed before playback started.');
            }
            connection.subscribe(session.player);
            this.startPlayback(session);
            return true;
        } catch (error) {
            this.sessions.delete(guild.id);
            this.musicPlayer.leave(guild.id);
            throw error;
        }
    }

    hasSession(guildId: string): boolean
    {
        return this.sessions.has(guildId);
    }

    leave(guildId: string): boolean
    {
        const session = this.sessions.get(guildId);
        if (!session) return false;

        this.musicPlayer.leave(guildId);
        session.activeStream?.cancel();
        session.player.stop(true);
        this.sessions.delete(guildId);
        return true;
    }

    async setAnnouncementChannel(guildId: string, channelId: string): Promise<void>
    {
        const session = this.sessions.get(guildId);
        if (!session) throw new Error('Join a voice channel before setting the music announcement channel.');
        if (!await new model_music_queue().setAnnouncementChannel(session.queueId, channelId)) {
            throw new Error(`Could not save music announcement channel ${channelId} for server ${guildId}.`);
        }
        session.announcementChannelId = channelId;
    }

    async queueTrack(guildId: string, query: string, sources: MusicSourceId[], requesterId: string): Promise<musicQueueSong>
    {
        if (!this.sessions.has(guildId)) {
            throw new Error('Join a voice channel with /music join before playing a song.');
        }
        const track = await this.resolveTrack(query, sources);
        return this.queueResolvedTrack(guildId, track, requesterId);
    }

    resolveTrack(query: string, sources: MusicSourceId[]): Promise<ResolvedMusicTrack>
    {
        return this.musicYtdlp.resolveTrack(query, sources);
    }

    resolveTracks(query: string, sources: MusicSourceId[]): Promise<ResolvedMusicTrack[]>
    {
        return this.musicYtdlp.resolveTracks(query, sources);
    }

    async queueResolvedTrack(guildId: string, track: ResolvedMusicTrack, requesterId: string): Promise<musicQueueSong>
    {
        const [song] = await this.queueResolvedTracks(guildId, [track], requesterId);
        return song;
    }

    async queueResolvedTracks(
        guildId: string,
        tracks: ResolvedMusicTrack[],
        requesterId: string
    ): Promise<musicQueueSong[]>
    {
        if (!tracks.length) throw new Error('At least one music track is required to add songs to the queue.');

        return this.withQueueLock(guildId, async () => {
            const session = this.sessions.get(guildId);
            if (!session) throw new Error('Join a voice channel with /music join before playing a song.');
            const songModel = new model_music_queue_songs();
            if (!await songModel.beginTransaction()) throw new Error('Could not start a music queue transaction.');

            let createdSongs: musicQueueSong[];
            try {
                const nextQueueNumber = await songModel.nextQueueNumber(session.queueId);
                if (nextQueueNumber === false) throw new Error('Could not determine the next queue position.');

                createdSongs = [];
                for (const [index, track] of tracks.entries()) {
                    const created = await songModel.addSong({
                        id: randomUUID(),
                        queue_id: session.queueId,
                        title: track.title,
                        source: track.source,
                        source_url: track.url,
                        duration_seconds: track.durationSeconds,
                        queue_number: nextQueueNumber + index,
                        file_path: null,
                        created_by: requesterId,
                    });
                    if (!created) throw new Error(`Could not save playlist song ${index + 1} to the queue.`);
                    createdSongs.push(created);
                }
                if (!await songModel.commit()) throw new Error('Could not commit music queue songs.');
            } catch (error) {
                try {
                    const rolledBack = await songModel.rollBack();
                    if (!rolledBack) log.warning(`Could not roll back music queue songs for server ${guildId}.`);
                } catch (rollbackError) {
                    log.warning(`Could not roll back music queue songs for server ${guildId}: ${rollbackError}`);
                }
                throw error;
            }

            this.startPlayback(session);
            return createdSongs;
        });
    }

    async listQueue(guildId: string): Promise<{queueId: string; songs: musicQueueSong[]} | null>
    {
        let queueId = this.sessions.get(guildId)?.queueId;
        if (!queueId) {
            const queue = await new model_music_queue().getOrCreateForServer(guildId);
            if (!queue) throw new Error('Could not load the server music queue.');
            queueId = queue.id;
        }
        const songs = await new model_music_queue_songs().listForQueue(queueId, false);
        if (songs === false) throw new Error('Could not load the server music queue.');
        return {queueId, songs};
    }

    async skip(guildId: string): Promise<musicQueueSong | false>
    {
        const session = this.sessions.get(guildId);
        if (!session?.currentSong) return false;
        const skippedSong = session.currentSong;

        if (!await new model_music_queue_songs().markSkipped(skippedSong)) {
            throw new Error('Could not mark the current song as skipped.');
        }
        session.currentSong = {...skippedSong, skipped: true, file_path: null};
        session.activeStream?.cancel();
        session.player.stop(true);
        return skippedSong;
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
                if (session.restartRequested && !isConnectionDestroyed(session.connection)) {
                    session.restartRequested = false;
                    this.startPlayback(session);
                }
            });
        session.pump = pump;
    }

    private async runPlayback(session: PlaybackSession): Promise<void>
    {
        const songModel = new model_music_queue_songs();
        let lastCompletedSong: musicQueueSong | null = null;
        while (!isConnectionDestroyed(session.connection)) {
            const songs = await songModel.listForQueue(session.queueId, false);
            if (songs === false) throw new Error('Could not load the server music queue.');
            if (isConnectionDestroyed(session.connection)) return;
            if (!songs.length) {
                if (lastCompletedSong) void this.announceQueueFinished(session, lastCompletedSong);
                return;
            }

            const song = songs[0];
            lastCompletedSong = null;
            session.currentSong = song;
            try {
                if (song.skipped) continue;
                await this.playStream(session, song);

                if (isConnectionDestroyed(session.connection)) return;
                if (session.currentSong?.skipped) continue;
                if (!await songModel.markPlayed(song)) {
                    throw new Error(`Could not mark song ${song.id} as played.`);
                }
                lastCompletedSong = song;
            } catch (error) {
                if (session.currentSong?.skipped || isConnectionDestroyed(session.connection)) continue;
                log.warning(`Could not play music queue song ${song.id} in server ${session.guildId}: ${error}`);
                if (!await songModel.markSkipped(song)) {
                    throw new Error(`Could not mark failed song ${song.id} as skipped.`);
                }
            } finally {
                session.currentSong = null;
            }
        }
    }

    private playStream(session: PlaybackSession, song: musicQueueSong): Promise<void>
    {
        const stream = this.musicYtdlp.createAudioStream(song.source_url);
        session.activeStream = stream;

        let resource;
        try {
            resource = createAudioResource(stream.output, {
                inputType: StreamType.Raw,
                inlineVolume: true,
            });
            if (!resource.volume) throw new Error('Could not initialize music playback volume control.');
            resource.volume.setVolume(DEFAULT_MUSIC_VOLUME);
        } catch (error) {
            stream.cancel();
            const clearActiveStream = () => {
                if (session.activeStream === stream) session.activeStream = null;
            };
            void stream.finished.then(clearActiveStream, clearActiveStream);
            throw error;
        }

        return new Promise((resolve, reject) => {
            let finished = false;
            const finish = async (playerError?: Error) => {
                if (finished) return;
                finished = true;
                session.player.off('error', onError);
                session.player.off(AudioPlayerStatus.Idle, onIdle);
                stream.output.off('error', onError);

                if (playerError) stream.cancel();
                let streamError: Error | null = null;
                try {
                    await stream.finished;
                } catch (error) {
                    streamError = error instanceof Error ? error : new Error(String(error));
                }
                if (session.activeStream === stream) session.activeStream = null;

                if (session.currentSong?.skipped || isConnectionDestroyed(session.connection)) {
                    resolve();
                } else if (playerError || streamError) {
                    reject(playerError ?? streamError);
                } else {
                    resolve();
                }
            };
            const onIdle = () => { void finish(); };
            const onError = (error: Error) => { void finish(error); };
            const onStreamFailure = (error: unknown) => {
                if (session.currentSong?.skipped || isConnectionDestroyed(session.connection)) return;
                session.player.stop(true);
                void finish(error instanceof Error ? error : new Error(String(error)));
            };

            session.player.once(AudioPlayerStatus.Idle, onIdle);
            session.player.once('error', onError);
            stream.output.once('error', onError);
            void stream.finished.catch(onStreamFailure);

            if (session.currentSong?.skipped || isConnectionDestroyed(session.connection)) {
                stream.cancel();
                void finish();
                return;
            }
            void this.announceNowPlaying(session, song);
            session.player.play(resource);
        });
    }

    private async announceNowPlaying(session: PlaybackSession, song: musicQueueSong): Promise<void>
    {
        const requester = /^\d{17,20}$/.test(song.created_by) ? `<@${song.created_by}>` : '@unknown';
        await this.sendQueueAnnouncement(
            session,
            `Playing song ${song.title} requested by ${requester}`,
            song.id
        );
    }

    private async announceQueueFinished(session: PlaybackSession, song: musicQueueSong): Promise<void>
    {
        await this.sendQueueAnnouncement(
            session,
            lang.translate('music', 'QUEUE_PLAYBACK_FINISHED', [song.title]),
            song.id
        );
    }

    private async sendQueueAnnouncement(session: PlaybackSession, content: string, songId: string): Promise<void>
    {
        const channelId = session.announcementChannelId;
        if (!channelId) return;
        try {
            const channel = await session.guild.client.channels.fetch(channelId);
            if (!channel || !channel.isTextBased() || !('send' in channel) || typeof channel.send !== 'function') {
                log.warning(`Music announcement channel ${channelId} is unavailable or not text based in server ${session.guildId}.`);
                return;
            }

            await channel.send({
                content,
                allowedMentions: {parse: []},
            });
        } catch (error) {
            log.warning(`Could not announce music queue song ${songId} in channel ${channelId}: ${error}`);
        }
    }
}
