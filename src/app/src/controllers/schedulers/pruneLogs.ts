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

import cron from 'node-cron';
import type { ScheduledTask } from 'node-cron';
import type entryPoint from '#src/entryPoint.ts';
import config from '#includes/config.ts';
import log from '#includes/log.ts';
import { rm } from 'node:fs/promises';

export default class pruneLogs
{
    // readonly interval = '* * * * *';
    readonly interval = '0 1 * * *';
    readonly active = true;
    readonly main: entryPoint;

    constructor(main: entryPoint)
    {
        this.main = main;
    }

    schedule(): ScheduledTask
    {
        let task = cron.schedule(this.interval, async () => this.execute(), {
            timezone: config.TZ,
            noOverlap: true,
            name: 'prune-logs'
        });
        return task;
    }

    async execute(): Promise<boolean>
    {
        log.info('Starting prune logs');

        try {
            let pathsDelete = log.getPruneLogs();
            
            if(!pathsDelete.length){
                return true;
            }

            log.info(`[pruneLogs] Found ${pathsDelete.length} paths to delete`);

            pathsDelete.forEach(async (path: string) => {
                log.info(`[pruneLogs] Removing path: ${path}`);
                try{
                    await rm(path, {recursive: true});
                    log.info(`[pruneLogs] Removed path: ${path}`);
                }catch(error){
                    log.err(`[pruneLogs] Error removing path: ${path} | ${error}`);
                }
            });
            return true;
        } catch (error) {
            log.err(`Unable to run pruneLogs: ${error}`);
            return false;
        }
    }
}