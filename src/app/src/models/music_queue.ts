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

import model_base from '#models/base.ts';
import log from '#includes/log.ts';
import { fieldTypeInterface } from '#interfaces/fieldInterface.ts';
import type { fieldInterface } from '#interfaces/fieldInterface.ts';

const musicQueueFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, pk: true},
    server: {label: 'Server', type: fieldTypeInterface.string, minLength: 1, maxLength: 255},
    channel_id: {label: 'Announcement Channel ID', type: fieldTypeInterface.string, maxLength: 255},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
} as const satisfies Record<string, fieldInterface>;

export default class model_music_queue extends model_base
{
    table = 'music_queue';
    fields = musicQueueFields;

    async getOrCreateForServer(serverId: string): Promise<{id: string; server: string} | false>
    {
        try {
            const existing = await this.select(
                'id, server',
                [],
                `server = ${this.bind(serverId)}`,
                '',
                1
            );
            if (existing.rows[0]) return existing.rows[0] as {id: string; server: string};

            const created = await this.save({server: serverId}, {forceInsert: true});
            if (created) return created as {id: string; server: string};

            const raced = await this.select(
                'id, server',
                [],
                `server = ${this.bind(serverId)}`,
                '',
                1
            );
            return raced.rows[0] as {id: string; server: string} | undefined ?? false;
        } catch (error) {
            log.warning(`Could not load music queue for server ${serverId}: ${error}`);
            return false;
        }
    }

    async setAnnouncementChannel(queueId: string, channelId: string): Promise<boolean>
    {
        return Boolean(await this.save({id: queueId, channel_id: channelId}));
    }

    async createFreshForServer(serverId: string): Promise<{id: string; server: string; previousQueueId: string | null} | false>
    {
        try {
            if (!await this.beginTransaction()) return false;

            const existing = await this.select(
                'id, server',
                [],
                `server = ${this.bind(serverId)} FOR UPDATE`
            );
            const previousQueueId = existing.rows[0]?.id ?? null;
            if (previousQueueId && !await this.deleteByPrimaryKey(previousQueueId)) {
                throw new Error('Could not delete the previous music queue.');
            }

            const created = await this.save({server: serverId}, {forceInsert: true});
            if (!created) throw new Error('Could not insert a fresh music queue.');
            if (!await this.commit()) throw new Error('Could not commit the fresh music queue.');

            return {
                id: created.id,
                server: created.server,
                previousQueueId,
            };
        } catch (error) {
            await this.rollBack().catch(rollbackError => {
                log.warning(`Could not roll back music queue creation for server ${serverId}: ${rollbackError}`);
            });
            log.warning(`Could not create fresh music queue for server ${serverId}: ${error}`);
            return false;
        }
    }
}
