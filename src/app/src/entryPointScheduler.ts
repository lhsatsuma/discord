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

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ScheduledTask } from 'node-cron';
import entryPoint from '#src/entryPoint.ts';
import log from '#includes/log.ts';
import type redisWatchInterface from '#interfaces/redisWatchInterface.ts';

type SchedulerController = {
    active?: boolean;
    schedule: () => ScheduledTask;
};

export default class entryPointScheduler extends entryPoint
{
    private scheduledTasks: ScheduledTask[] = [];

    async init(): Promise<boolean>
    {
        const initialized = await super.init();
        if (!initialized) {
            return false;
        }

        await this.loadSchedulers();
        await this.loadRedisWatch();
        this.finishInit();
        return true;
    }

    private async loadSchedulers(): Promise<void>
    {
        const schedulerPath = path.join(process.cwd(), 'src', 'controllers', 'schedulers');
        const schedulerFiles = fs.readdirSync(schedulerPath)
            .filter((filename) => filename.endsWith('.ts') && !filename.endsWith('.d.ts'));

        for (const filename of schedulerFiles) {
            const moduleUrl = pathToFileURL(path.join(schedulerPath, filename)).href;
            const schedulerModule = await import(moduleUrl);
            const Scheduler = schedulerModule.default as new (client: entryPoint) => SchedulerController;
            const scheduler = new Scheduler(this);

            if (scheduler.active === false) {
                log.info(`Scheduler ${filename} is disabled.`);
                continue;
            }

            const task = scheduler.schedule();
            task.on('execution:failed', ({error}) => {
                log.err(`Scheduler ${filename} execution failed: ${error ?? 'unknown error'}`);
            });
            this.scheduledTasks.push(task);
            log.info(`Scheduler ${filename} started.`);
        }
    }

    private async loadRedisWatch()
    {
        const redisWatchPath = path.join(process.cwd(), 'src', 'controllers', 'schedulers', 'redisWatch');
        if (!fs.existsSync(redisWatchPath)) return;

        const redisWatchFiles = fs.readdirSync(redisWatchPath)
            .filter(filename => filename.endsWith('.ts') && !filename.endsWith('.d.ts'));
        for (const filename of redisWatchFiles) {
            const moduleUrl = pathToFileURL(path.join(redisWatchPath, filename)).href;
            const redisWatchModule = await import(moduleUrl);
            const RedisWatch = redisWatchModule.default as new (client: entryPoint) => redisWatchInterface;
            const redisWatch = new RedisWatch(this).init();

            if (redisWatch.inactive) {
                log.info(`Redis watch ${filename} is disabled.`);
                continue;
            }

            await redisWatch.build();
            log.info(`Redis watch ${filename} started for channel ${redisWatch.name}.`);
        }
    }
}
