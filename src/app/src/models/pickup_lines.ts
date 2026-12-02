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

const pickupLineFields = {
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
        maxLength: 255,
    },
    locale: {
        label: 'Locale',
        type: fieldTypeInterface.string,
        minLength: 1,
        maxLength: 10,
    },
    server: {
        label: 'Server',
        type: fieldTypeInterface.string,
        maxLength: 255,
    },
    content: {
        label: 'Content',
        type: fieldTypeInterface.string,
    }
} as const satisfies Record<string, fieldInterface>;

type pickupLineFieldName = keyof typeof pickupLineFields;
type pickupLineFilter = Pick<Record<pickupLineFieldName, string | undefined>, 'locale' | 'server'>;

class model_pickup_lines extends model_base
{
    table = 'pickup_lines';
    fields = pickupLineFields;

    async getRandom(fields: pickupLineFilter)
    {
        try{
            const res = await this.select(
                'content',
                [],
                `(server = ${this.bind(fields.server)} OR (server IS NULL AND created_by = 'SYSTEM')) AND locale = ${this.bind(fields.locale)}`,
                "RANDOM()",
                1
            );
            return res.rows[0];
        }catch(e){
            log.warning('Error on database');
            return false;
        }
    }
}

const instance = new model_pickup_lines();
export default instance;
