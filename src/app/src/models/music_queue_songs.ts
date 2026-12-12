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

const musicQueueSongFields = {
    id: {label: 'ID', type: fieldTypeInterface.uuid, pk: true},
    queue_id: {label: 'Queue ID', type: fieldTypeInterface.uuid},
    title: {label: 'Title', type: fieldTypeInterface.string, minLength: 1, maxLength: 500},
    source: {label: 'Source', type: fieldTypeInterface.string, minLength: 1, maxLength: 20},
    source_url: {label: 'Source URL', type: fieldTypeInterface.text},
    duration_seconds: {label: 'Duration in Seconds', type: fieldTypeInterface.number},
    queue_number: {label: 'Queue Number', type: fieldTypeInterface.number},
    skipped: {label: 'Skipped', type: fieldTypeInterface.boolean},
    played: {label: 'Played', type: fieldTypeInterface.boolean},
    file_path: {label: 'Temporary File Path', type: fieldTypeInterface.text},
    created_at: {label: 'Created At', type: fieldTypeInterface.datetime},
    updated_at: {label: 'Updated At', type: fieldTypeInterface.datetime},
    created_by: {label: 'Created By', type: fieldTypeInterface.string, maxLength: 255},
} as const satisfies Record<string, fieldInterface>;

export type musicQueueSong = {
    id: string;
    queue_id: string;
    title: string;
    source: 'youtube' | 'soundcloud';
    source_url: string;
    duration_seconds: number;
    queue_number: number;
    skipped: boolean;
    played: boolean;
    file_path: string | null;
    created_by: string;
};

export default class model_music_queue_songs extends model_base
{
    table = 'music_queue_songs';
    fields = musicQueueSongFields;

    async listForQueue(queueId: string, includePlayed = true): Promise<musicQueueSong[] | false>
    {
        try {
            const playedFilter = includePlayed ? '' : ' AND played = false';
            const result = await this.select(
                'id, queue_id, title, source, source_url, duration_seconds, queue_number, skipped, played, file_path, created_by',
                [],
                `queue_id = ${this.bind(queueId)} AND skipped = false${playedFilter}`,
                'queue_number'
            );
            return result.rows as musicQueueSong[];
        } catch (error) {
            log.warning(`Could not load songs for music queue ${queueId}: ${error}`);
            return false;
        }
    }

    async nextQueueNumber(queueId: string): Promise<number | false>
    {
        try {
            const result = await this.select(
                'COALESCE(MAX(queue_number), 0) + 1 AS next_number',
                [],
                `queue_id = ${this.bind(queueId)}`
            );
            return Number(result.rows[0]?.next_number ?? 1);
        } catch (error) {
            log.warning(`Could not determine the next music queue number for ${queueId}: ${error}`);
            return false;
        }
    }

    async addSong(song: Omit<musicQueueSong, 'played' | 'skipped'>): Promise<musicQueueSong | false>
    {
        const result = await this.save({
            ...song,
            skipped: false,
            played: false,
        }, {forceInsert: true});
        return result ? result as musicQueueSong : false;
    }

    async markPlayed(song: musicQueueSong): Promise<boolean>
    {
        return Boolean(await this.save({id: song.id, played: true, file_path: null}));
    }

    async markSkipped(song: musicQueueSong): Promise<boolean>
    {
        return Boolean(await this.save({id: song.id, skipped: true, file_path: null}));
    }

    async updateFilePath(song: musicQueueSong, filePath: string): Promise<boolean>
    {
        return Boolean(await this.save({id: song.id, file_path: filePath}));
    }

    async clearFilePath(song: musicQueueSong): Promise<boolean>
    {
        return Boolean(await this.save({id: song.id, file_path: null}));
    }
}
