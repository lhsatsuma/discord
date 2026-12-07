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

import entryPoint from "#src/entryPoint.ts";
import * as Discord from 'discord.js';
import pidusage from 'pidusage';
import config from '#includes/config.ts';
import redisCache from '#includes/cache/redis_cache.ts';
import log from '#includes/log.ts';

const PROCESS_INFO_TTL_SECONDS = 300;
const PROCESS_HEARTBEAT_INTERVAL_MS = config.DISCORD_BOT_HEARTBEAT * 1000;

export default class processRunning
{
    name: string;
    main: entryPoint;
    redisKey: string;
    processInfo: Record<string, any> | undefined;
    constructor(main: entryPoint, entryMode: string)
    {
        this.main = main;
        this.name = entryMode;
        this.redisKey = `ds-bot:${this.name}:info`;
    }

    init(): this
    {
        this.processInfo = this.getRunningInfo();
        return this;
    }

    async saveInfo(): Promise<boolean>
    {
        this.processInfo = this.getRunningInfo();
        return redisCache.set(this.redisKey, this.processInfo, PROCESS_INFO_TTL_SECONDS);
    }

    startHeartbeat()
    {
        let saving = false;
        const heartbeat = setInterval(async () => {
            if (saving) return;
            saving = true;
            try {
                if (!await this.saveInfo()) {
                    log.warning(`Could not update ${this.name} process heartbeat in Redis.`);
                }
            } catch (error) {
                log.warning(`Could not update ${this.name} process heartbeat: ${error}`);
            } finally {
                saving = false;
            }
        }, PROCESS_HEARTBEAT_INTERVAL_MS);
        heartbeat.unref();
        return heartbeat;
    }

    getRunningInfo()
    {
        let platform: string = 'N/A';
        switch (process.platform) {
            case 'win32' :
                platform = 'Windows';
                break;
            case 'darwin' :
                platform = 'Mac';
                break;
            case 'linux' :
                platform = 'Linux';
                break;
            default:
                break;
        }

        return {
            entryMode: global.entryMode,
            pid: process.pid,
            platform: platform,
            nodeVersion: process.version,
            discordjsVersion: Discord.version,
            appVersion: process.env.npm_package_version,
            startAppTime: global.startTimeApp,
            heartbeatInterval: config.DISCORD_BOT_HEARTBEAT,
            lastHeartbeatAt: new Date().toISOString(),
        }   
    }

    checkRunningPid()
    {
        try {
			process.kill(this.processInfo?.pid, 0);
			return true;
		} catch(e) {
			return false;
		}
    }

    async getUptime()
    {
        let uptime = 0;
        try{
            const stats = await pidusage([this.processInfo?.pid]);
            uptime = stats[this.processInfo?.pid].elapsed / 1000;
        }catch(e){
            return '';
        }

        let days = Math.floor(uptime / (3600*24));
        let hours = Math.floor(uptime % (3600*24) / 3600);
        let minutes = Math.floor(uptime % 3600 / 60);
        let seconds = Math.floor(uptime % 60);
        return (days ? days+' days ' : '')+(hours ? hours+ ' hours ' : '')+(minutes ? minutes+ ' minutes ' : '')+(seconds ? seconds+ ' seconds' : '');
    }
}
