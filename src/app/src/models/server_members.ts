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

import log from '#includes/log.ts';
import model_base from '#models/base.ts';
import { fieldTypeInterface } from '../interfaces/fieldInterface.ts';
import type { fieldInterface } from '../interfaces/fieldInterface.ts';

const serverMemberFields = {
    id: {
        label: 'ID',
        type: fieldTypeInterface.uuid,
        minLength: 36,
        maxLength: 36,
        pk: true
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
        minLength: 1,
        maxLength: 255,
    },
    server: {
        label: 'Server',
        type: fieldTypeInterface.string,
        maxLength: 255,
    },
    user_id: {
        label: 'User ID',
        type: fieldTypeInterface.string,
        maxLength: 255,
    },
    username: {
        label: 'Username',
        type: fieldTypeInterface.string,
        maxLength: 255,
    },
    birthdate: {
        label: 'Birthdate',
        type: fieldTypeInterface.string,
    }
} as const satisfies Record<string, fieldInterface>;

type serverMemberFieldName = keyof typeof serverMemberFields;
type serverMemberFilter = Pick<Record<serverMemberFieldName, string | undefined>, 'server' | 'user_id'>;

export interface birthdayRecord
{
    id: string;
    server: string;
    user_id: string;
    username: string | null;
    birthdate: Date | string;
}

export default class model_server_members extends model_base
{
    table = 'server_members';
    fields = serverMemberFields;
    id?: string;
    created_at?: Date | string;
    updated_at?: Date | string;
    created_by?: string;
    server?: string | null;
    user_id?: string | null;
    username?: string | null;
    birthdate?: Date | string | null;

    async upsertMember(server: string, userId: string, username: string): Promise<boolean>
    {
        let existing = await this.selectActive({server, user_id: userId});
        if (existing === false) return false;
        const fields = {
            ...(existing ? {id: existing.id} : {}),
            server,
            user_id: userId,
            username: username.slice(0, 255),
            created_by: userId,
        };
        if (await this.save(fields)) return true;

        // A concurrent insert may have created this member after the initial lookup.
        existing = await this.selectActive({server, user_id: userId});
        if (!existing) return false;
        return await this.save({...fields, id: existing.id}) !== false;
    }

    async getUsernamesByIds(server: string, userIds: string[]): Promise<Record<string, string>>
    {
        if (!userIds.length) return {};

        this.bind(server);
        this.bind(userIds);
        const result = await this.select(
            'user_id, username',
            [],
            `server = $1 AND user_id = ANY($2::text[])`
        );
        return Object.fromEntries(result.rows
            .filter((row: {user_id: string; username: string | null}) => typeof row.username === 'string' && row.username.length > 0)
            .map((row: {user_id: string; username: string}) => [row.user_id, row.username]));
    }

    async selectActive(fields: serverMemberFilter): Promise<this | null | false>
    {
        this.resetFields();

        try {
            const result = await this.select(
                Object.keys(this.fields).join(', '),
                [],
                `server = ${this.bind(fields.server)} AND user_id = ${this.bind(fields.user_id)}`,
                '',
                1
            );
            if (result.rowCount < 1) {
                return null;
            }

            const record = result.rows[0];
            if (!record) {
                return false;
            }

            Object.assign(this, record);
            return this;
        } catch (error) {
            log.warning(`Error selecting server member: ${error}`);
            return false;
        }
    }

    async getMembersBirthdays(fields: Pick<serverMemberFilter, 'server'>): Promise<birthdayRecord[] | false>
    {
        try {
            const result = await this.select(
                'id, server, user_id, username, birthdate',
                [],
                `server = ${this.bind(fields.server)} AND birthdate IS NOT NULL`,
                'EXTRACT(MONTH FROM birthdate), EXTRACT(DAY FROM birthdate)'
            );
            return result.rows as birthdayRecord[];
        } catch (error) {
            log.warning(`Error selecting server member birthdays: ${error}`);
            return false;
        }
    }

    async getBirthdaysForDate(month: number, day: number): Promise<birthdayRecord[] | false>
    {
        try {
            const result = await this.select(
                'id, server, user_id, username, birthdate',
                [],
                `birthdate IS NOT NULL AND EXTRACT(MONTH FROM birthdate) = ${this.bind(month)} AND EXTRACT(DAY FROM birthdate) = ${this.bind(day)}`,
                'server, user_id'
            );
            return result.rows as birthdayRecord[];
        } catch (error) {
            log.warning(`Error selecting birthdays for ${month}/${day}: ${error}`);
            return false;
        }
    }
}
