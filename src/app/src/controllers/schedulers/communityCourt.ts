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
import type {ScheduledTask} from 'node-cron';
import type entryPoint from '#src/entryPoint.ts';
import config from '#includes/config.ts';
import lang, {DEFAULT_LOCALE} from '#includes/lang.ts';
import log from '#includes/log.ts';
import model_servers from '#models/server.ts';
import modelCourt from '#models/community_court.ts';
import {refreshTrial} from '#commands/court/courtHelpers.ts';

export default class CommunityCourtSchedule
{
    readonly interval = '* * * * *';
    readonly active = true;
    private readonly main: entryPoint;

    constructor(main: entryPoint)
    {
        this.main = main;
    }

    schedule(): ScheduledTask
    {
        return cron.schedule(this.interval, async () => this.finishDueCases(), {
            timezone: config.TZ,
            noOverlap: true,
            name: 'community-court-verdicts',
        });
    }

    private async finishDueCases(): Promise<void>
    {
        const model = new modelCourt();
        for (const courtCase of await model.dueCases()) {
            try {
                const counts = await model.counts(courtCase.id);
                const verdict = counts.innocent > counts.guilty
                    ? 'innocent'
                    : counts.guilty > counts.innocent
                        ? 'guilty'
                        : 'tie';
                if (!await model.finishVoting(courtCase.id, verdict)) continue;

                const updated = await model.getById(courtCase.id);
                if (!updated) continue;
                const serverSettings = await new model_servers().getServerSettings(updated.server);
                await lang.runWithLocale(serverSettings === false ? DEFAULT_LOCALE : serverSettings.locale, async () => {
                    const guild = await this.main.guilds.fetch(updated.server).catch(() => null);
                    if (guild) await refreshTrial(guild, updated, model);
                });
            } catch (error) {
                log.warning(`Could not publish Community Court verdict for case ${courtCase.case_number}: ${error}`);
            }
        }
    }
}
