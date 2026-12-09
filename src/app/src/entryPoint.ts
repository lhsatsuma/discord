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

import config from '#includes/config.ts';
import processRunning from '#includes/processRunning.ts';
import lang from '#includes/lang.ts';
import db from '#includes/database/database_pg.ts';
import log from '#includes/log.ts';
import utils from '#includes/utils.ts';
import {Client, GatewayIntentBits, Partials} from 'discord.js';
import redisCache from '#includes/cache/redis_cache.ts';

export default class entryPoint extends Client
{
	author: {name: string; iconURL?: string};
    runningPid: processRunning;
    autoLoginAPI: boolean =  true;
    constructor()
    {
        super({
			intents: [
				GatewayIntentBits.Guilds,
				GatewayIntentBits.GuildMessages,
				GatewayIntentBits.MessageContent,
				GatewayIntentBits.GuildMembers,
				GatewayIntentBits.DirectMessageReactions,
				GatewayIntentBits.GuildMessageReactions,
				GatewayIntentBits.GuildVoiceStates,
			],
			partials: [
				Partials.Message,
				Partials.Channel,
				Partials.Reaction
			]
		});

		this.author = {name: config.DISCORD_BOT_NAME};
		const configuredIconUrl = config.DISCORD_BOT_ICON.trim();
		if (configuredIconUrl) {
			try {
				const iconUrl = new URL(configuredIconUrl);
				if (iconUrl.protocol !== 'https:' && iconUrl.protocol !== 'http:') {
					throw new TypeError('Expected an HTTP or HTTPS URL.');
				}
				this.author.iconURL = iconUrl.toString();
			} catch (error) {
				log.warning(`Ignoring invalid DISCORD_BOT_ICON URL: ${error}`);
			}
		}
        this.runningPid = new processRunning(this, global.entryMode).init();
    }
    async init(): Promise<boolean>
    {
        const processInfo = this.runningPid.processInfo;
        if (!processInfo) {
            return false;
        }

        
        if (!await redisCache.checkConnection()) {
            throw new Error('Redis is unavailable; the bot application cannot start.');
        }

        if (!await this.runningPid.saveInfo()) {
            log.warning(`Could not save ${global.entryMode} process info to Redis during startup.`);
        }
        this.runningPid.startHeartbeat();

        log.info("=".repeat(40));
        log.info(`Starting ${processInfo.entryMode}`);
        log.info(`Node ${processInfo.nodeVersion} | Discord.JS v${processInfo.discordjsVersion} | App v${processInfo.appVersion}`);
        log.info("=".repeat(40));

        log.debug('Loading locale for: '+config.DISCORD_BOT_LOCALE);
        if (!await this.loadLocale()) {
            log.fatal('Failed to load locale, aborting execution!');
            throw new Error('Failed to load locale.');
        }

        log.debug('Testing database connection...');
        if (!await this.dbTestConnection()) {
            log.fatal('Could not connect to the database.');
            throw new Error('Could not connect to the database.');
        }
        log.debug('Successfully connected to the database.');

        const ready = new Promise<void>((resolve) => {
            this.once('clientReady', () => {
                if (config.DISCORD_BOT_DESCRIPTION) {
                    this.user?.setActivity({name: config.DISCORD_BOT_DESCRIPTION});
                }

                resolve();
            });
        });

        log.debug('Connecting to the API...');
        try {
            if(!this.autoLoginAPI){
                log.warning('autoLoginAPI is disabled!');
                return true;
            }

            const loggedIn = await this.login(config.DISCORD_BOT_TOKEN);
            if (loggedIn) {
                log.debug(`Connected to the Discord API as ${this.user?.tag}`);
            }
        } catch (error) {
            log.fatal(`Could not connect to the API: ${error}`);
            throw error;
        }

        await ready;
        return true;
    }

    finishInit()
    {
        let load_time = Date.now() - global.startTimeApp.getTime();
        log.info("=".repeat(40));
        log.info('Bot started successfully.');
        log.info(`Startup time: ${load_time} ms | RAM: ${utils.memoryUsage().total}/${utils.memoryUsage().used}`);
        log.info("=".repeat(40));

    }

    async loadLocale()
    {
		if(!await lang.importLocales()){
            return false;
        }
        return true;
    }

    async dbTestConnection()
    {
        let db_connected = await db.testConnection();
        if(!db_connected.status){
            log.fatal(db_connected.err);
            return false;
        }
        return true;
    }

}
