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

import {
    VoiceConnectionStatus,
    entersState,
    joinVoiceChannel,
    type VoiceConnection,
} from '@discordjs/voice';
import type {Guild, VoiceBasedChannel} from 'discord.js';

export default class MusicPlayer
{
    private readonly connections = new Map<string, VoiceConnection>();
    private readonly joiningGuilds = new Set<string>();
    private readonly disconnectTimeouts = new Map<string, NodeJS.Timeout>();

    async join(guild: Guild, channel: VoiceBasedChannel): Promise<VoiceConnection | false>
    {
        if (this.connections.has(guild.id) || this.joiningGuilds.has(guild.id)) return false;
        this.joiningGuilds.add(guild.id);

        let connection: VoiceConnection | undefined;
        try {
            connection = joinVoiceChannel({
                channelId: channel.id,
                guildId: guild.id,
                adapterCreator: guild.voiceAdapterCreator,
                selfDeaf: true,
            });
            this.connections.set(guild.id, connection);
            connection.once(VoiceConnectionStatus.Destroyed, () => {
                this.clearDisconnectTimeout(guild.id);
                if (this.connections.get(guild.id) === connection) this.connections.delete(guild.id);
            });
            connection.on('stateChange', (_oldState, newState) => {
                if (newState.status === VoiceConnectionStatus.Disconnected) {
                    this.clearDisconnectTimeout(guild.id);
                    this.disconnectTimeouts.set(guild.id, setTimeout(() => {
                        if (connection?.state.status === VoiceConnectionStatus.Disconnected) connection.destroy();
                    }, 5_000));
                } else {
                    this.clearDisconnectTimeout(guild.id);
                }
            });

            try {
                await entersState(connection, VoiceConnectionStatus.Ready, 30_000);
            } catch (error) {
                throw new Error(`Could not join the voice channel: ${error}`);
            }
            if (connection.state.status === VoiceConnectionStatus.Destroyed) {
                throw new Error('Voice connection was destroyed before becoming ready.');
            }
            return connection;
        } catch (error) {
            if (this.connections.get(guild.id) === connection) this.connections.delete(guild.id);
            connection?.destroy();
            throw error;
        } finally {
            this.joiningGuilds.delete(guild.id);
        }
    }

    leave(guildId: string): void
    {
        const connection = this.connections.get(guildId);
        if (!connection) return;
        this.connections.delete(guildId);
        this.clearDisconnectTimeout(guildId);
        connection.destroy();
    }

    private clearDisconnectTimeout(guildId: string): void
    {
        const timeout = this.disconnectTimeouts.get(guildId);
        if (!timeout) return;
        clearTimeout(timeout);
        this.disconnectTimeouts.delete(guildId);
    }
}
