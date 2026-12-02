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
import {Client, GatewayIntentBits,  Partials, EmbedBuilder, Colors} from 'discord.js';

export default class entryPoint extends Client
{
	author: {name: string; iconURL?: string};
	super_admin_channel: any;
    heartbeatInterval: NodeJS.Timeout  | null = null;
    msgHeartbeat: Record<string,any> | null = null;
    runningPid: processRunning;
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

        await this.runningPid.saveInfo();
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
        log.info(lang.translate('system', 'LOCALE_SET', [config.DISCORD_BOT_LOCALE]));

        log.debug(lang.translate('system', 'START_LOADING_DATABASE'));
        if (!await this.dbTestConnection()) {
            log.fatal(lang.translate('system', 'START_LOADING_DATABASE_ERR'));
            throw new Error('Could not connect to the database.');
        }
        log.debug(lang.translate('system', 'START_LOADED_DATABASE'));

        const ready = new Promise<void>((resolve) => {
            this.once('clientReady', async () => {
                try {
                    this.super_admin_channel = await this.channels.fetch(config.DISCORD_BOT_ADMIN_CHANNEL);
                } catch (error) {
                    log.warning(`Could not load superadmin channel ${config.DISCORD_BOT_ADMIN_CHANNEL}: ${error}`);
                }

                if (config.DISCORD_BOT_DESCRIPTION) {
                    this.user?.setActivity({name: config.DISCORD_BOT_DESCRIPTION});
                }

                resolve();
            });
        });

        log.debug(lang.translate('system', 'START_TRY_CONNECT_API'));
        try {
            const loggedIn = await this.login(config.DISCORD_BOT_TOKEN);
            if (loggedIn) {
                log.debug(lang.translate('system', 'START_CONNECTED_API', [this.user?.tag]));
            }
        } catch (error) {
            log.fatal(lang.translate('system', 'START_TRY_CONNECT_API_ERR', [error]));
            throw error;
        }

        await ready;
        return true;
    }

    finishInit()
    {
        let load_time = Date.now() - global.startTimeApp.getTime();
        log.info("=".repeat(40));
        log.info(lang.translate('system', 'BOT_RUNNING'));
        log.info(lang.translate('system', 'LOAD_TIME', [load_time, utils.memoryUsage().total+'/'+utils.memoryUsage().used]));
        log.info("=".repeat(40));

        if (config.DISCORD_BOT_HEARTBEAT > 0 && (!this.shard || this.shard.ids.includes(0))) {
            this.sendHeartbeat();
        }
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

    async sendHeartbeat()
    {
		if(!!this.heartbeatInterval) {
			log.info('Clearing interval of heartbeat');
			clearInterval(this.heartbeatInterval);
			this.msgHeartbeat = null;
		}

		this.heartbeatInterval = setInterval(async () => {
            try {
                if(config.DISCORD_BOT_HEARTBEAT > 0 && this.super_admin_channel){
                    
                    log.debug('Sending heartbeat message for '+global.entryMode);
                    //Reset heartbeat to a new message.
                    if(this.msgHeartbeat){
                        if(new Date().toLocaleDateString(config.DISCORD_BOT_LOCALE) !== this.msgHeartbeat.date){
                            this.msgHeartbeat = null;
                        }
                    }

                    let dateNow = new Date();
                    const exampleEmbed = new EmbedBuilder()
                        .setColor(Colors.Blue)
                        .setTitle(`Sent a heartbeat for ${global.entryMode}!`)
                        .setAuthor(this.author)
                        .setThumbnail(this.super_admin_channel.guild.iconURL())
                        .setDescription("Last Update: "+dateNow.toLocaleString(config.DISCORD_BOT_LOCALE))
                        .setTimestamp();

                    if(this.msgHeartbeat){
                        try{
                            await this.msgHeartbeat.message.edit({ embeds: [exampleEmbed] });
                            return true;
                        }catch(e){
                            log.err('Error updating heartbeat: ' + e);
                        }
                    }

                    this.msgHeartbeat = {
                        date: new Date().toLocaleDateString(config.DISCORD_BOT_LOCALE)
                    };
                    this.msgHeartbeat.message = await this.super_admin_channel.send({ embeds: [exampleEmbed] });
                    log.debug('Heartbeat message sent for '+global.entryMode+' with ID: '+this.msgHeartbeat.message.id);
                }
            } catch (error) {
                log.warning(`Could not send heartbeat message: ${error}`);
            }
		}, config.DISCORD_BOT_HEARTBEAT * 1000);
	}
}
