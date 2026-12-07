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
import type entryPoint from '#src/entryPoint.ts';
import type redisWatchInterface from '#interfaces/redisWatchInterface.ts';
import redisCache from '#includes/cache/redis_cache.ts';

export default class redisWatchBase implements redisWatchInterface
{
    main: entryPoint;
    name: string = '';
    inactive: boolean = false;

    constructor(main: entryPoint)
    {
        this.main = main;
        return this;
    }

    init(): this
    {
        return this;
    }

    async build(): Promise<this>
    {
        await redisCache.subscribe(this.name, (serverId) => {
            void this.execute(serverId).catch((error: unknown) => {
                log.warning(`[redisWatch] Error on executing ${this.name}: ${error}`);
            });
        });
        return this;
    }

    async execute(content: any): Promise<any>
    {
        return true;
    }
}
