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
import { fieldTypeInterface } from '../interfaces/fieldInterface.ts';
import type { fieldInterface } from '../interfaces/fieldInterface.ts';

const serverConfigFields = {
    server_id: {
        label: 'Server ID',
        type: fieldTypeInterface.string,
        minLength: 1,
        maxLength: 255,
    },
    config_code: {
        label: 'Configuration Code',
        type: fieldTypeInterface.string,
        minLength: 1,
        maxLength: 255,
    },
    created_at: {
        label: 'Created At',
        type: fieldTypeInterface.datetime,
    },
    updated_at: {
        label: 'Updated At',
        type: fieldTypeInterface.datetime,
    },
    created_by: {
        label: 'Created By',
        type: fieldTypeInterface.string,
        maxLength: 255,
    },
    type: {
        label: 'Configuration Type',
        type: fieldTypeInterface.string,
        maxLength: 255,
    },
    value: {
        label: 'Configuration Value',
        type: fieldTypeInterface.string,
        maxLength: 255,
    },
    long_value: {
        label: 'Long Configuration Value',
        type: fieldTypeInterface.text,
    },
} as const satisfies Record<string, fieldInterface>;

export type serverConfigRecord = {
    server_id: string;
    config_code: string;
    type: string;
    value: string | null;
    long_value: string | null;
};

export default class model_server_config extends model_base
{
    table = 'server_config';
    fields = serverConfigFields;

    async listByServer(serverId: string, configCodes?: readonly string[]): Promise<serverConfigRecord[] | false>
    {
        try {
            const where = configCodes?.length
                ? `server_id = ${this.bind(serverId)} AND config_code = ANY(${this.bind([...configCodes])}::text[])`
                : `server_id = ${this.bind(serverId)}`;
            const result = await this.select(
                'server_id, config_code, type, value, long_value',
                [],
                where,
                'config_code'
            );
            return result.rows as serverConfigRecord[];
        } catch (error) {
            log.warning(`Error loading server configuration records for server ${serverId}: ${error}`);
            return false;
        }
    }

    static readValue(configs: Map<string, serverConfigRecord>, configCode: string): string | null
    {
        const config = configs.get(configCode);
        return config?.long_value ?? config?.value ?? null;
    }
}
