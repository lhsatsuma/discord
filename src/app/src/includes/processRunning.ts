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
import fs from 'fs';
import pidusage from 'pidusage';
import config from '#includes/config.ts';
export default class processRunning
{
    name: string;
    main: entryPoint;
    basePath: string;
    filePath: string;
    processInfo: Record<string,any> | undefined;
    constructor(main: entryPoint, entryMode: string)
    {
        this.main = main;
        this.basePath = process.cwd()+'/pids/';
        this.name = entryMode;
        this.filePath = this.basePath+this.name+'.json';
    }

    init()
    {
        if(this.name != globalThis.entryMode){
            this.processInfo = this.getFileInfo();
        }else{
            this.processInfo = this.getRunningInfo();
        }

        return this;
    }

    getFileInfo()
    {
        if(fs.existsSync(this.filePath)){
            return JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        }
        return false;
    }

    async saveInfo()
    {
        if(!fs.existsSync(this.basePath)){
            fs.mkdirSync(this.basePath,{ recursive: true });
        }
        return fs.writeFileSync(this.filePath, JSON.stringify(this.getRunningInfo()));
    }

    startHeartbeat()
    {
        const heartbeat = setInterval(() => {
            void this.saveInfo().catch((error) => {
                console.error(`Could not update ${this.name} process heartbeat:`, error);
            });
        }, 15000);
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
