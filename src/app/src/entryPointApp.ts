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

import entryPoint from '#src/entryPoint.ts';
import {Collection, Routes, REST, type SlashCommandBuilder} from 'discord.js';
import fs from 'fs';
import lang, { DEFAULT_LOCALE, type LocaleCode } from '#includes/lang.ts';
import log from '#includes/log.ts';
import config from '#includes/config.ts';
import redisCache from '#includes/cache/redis_cache.ts';
import model_servers from '#models/server.ts';;
import type appModalInterface from '#interfaces/appModalInterface.ts';
import type buttonInteractionInterface from '#interfaces/buttonInteractionInterface.ts';

export default class entryPointApp extends entryPoint
{
	commandsByLocale = new Map<LocaleCode, Collection<string, any>>();
	modals = new Map<LocaleCode, Collection<string, appModalInterface>>();
	buttons = new Map<LocaleCode, Collection<string, buttonInteractionInterface>>();
	private commandDefinitionsByLocale = new Map<
		LocaleCode,
		ReturnType<SlashCommandBuilder['toJSON']>[]
	>();
	private registeredGuildLocales = new Map<string, LocaleCode>();
	private guildCommandRegistrationQueue = new Map<string, Promise<void>>();
	private commandRest?: REST;

	constructor()
	{
		super();
	}

    async init(): Promise<boolean>
    {
        if (!await redisCache.checkConnection()) {
            throw new Error('Redis is unavailable; the bot application cannot start.');
        }

        const initialized = await super.init();
        if (!initialized) {
            return false;
        }

        const synchronizedGuilds = await new model_servers().syncJoinedGuilds(
            this.guilds.cache.map(guild => ({id: guild.id, name: guild.name}))
        );
        if (!synchronizedGuilds) {
            log.warning('Guild membership reconciliation failed during startup.');
        }

        log.debug('Loading commands...');
        const loadedCommands = await this.loadCommands();
        if (!loadedCommands) {
            log.fatal('Could not load commands.');
        }
        log.debug(`Successfully loaded commands. Total: ${loadedCommands}`);

        log.debug('Loading events...');
        const loadedEvents = await this.loadEvents();
        if (!loadedEvents) {
            log.fatal('Could not load events.');
        }
        log.debug(`Successfully loaded events. Total: ${loadedEvents}`);

        super.finishInit();
        return true;
    }

    async loadCommands()
    {
        const importPath = '#commands/';
        const basePath = './src/controllers/commands/';
        const commandPaths = fs.readdirSync(basePath);
        this.modals.clear();
        this.buttons.clear();
        this.commandsByLocale.clear();
        this.commandDefinitionsByLocale.clear();

        for (const locale of lang.availableLocales) {
            const commands = new Collection<string, any>();
            const modals = new Collection<string, appModalInterface>();
            const buttons = new Collection<string, buttonInteractionInterface>();
            const definitions: ReturnType<SlashCommandBuilder['toJSON']>[] = [];

            await lang.runWithLocale(locale.value, async () => {
                for (const commandName of commandPaths) {
                    const commandPath = `${basePath}${commandName}/${commandName}.ts`;
                    if (!fs.existsSync(commandPath)) {
                        log.err(`Command ${commandName} does not have a TypeScript module.`);
                        continue;
                    }

                    const commandModule = await import(`${importPath}${commandName}/${commandName}.ts`);
                    const command = new commandModule.default(this).init();
                    await command.build();

                    if (command.inactive) {
                        log.info(`Command ${commandName} is inactive.`);
                        continue;
                    }
                    if (!command.builded) {
                        throw new Error(`Command ${commandName} did not build for locale ${locale.value}.`);
                    }

                    commands.set(command.builded.name, command);
                    definitions.push(command.builded.toJSON());


                    await command.buildModals();
                    for (const modal of command.modals.values()) {
                        modals.set(modal.modalID, modal);
                    }
                    await command.buildButtons();
                    for (const button of command.buttons.values()) {
                        if (buttons.has(button.buttonID)) {
                            throw new Error(`Duplicate button handler ID "${button.buttonID}" for locale ${locale.value}.`);
                        }
                        buttons.set(button.buttonID, button);
                    }
                }
            });

            this.commandsByLocale.set(locale.value, commands);
            this.modals.set(locale.value, modals);
            this.buttons.set(locale.value, buttons);
            this.commandDefinitionsByLocale.set(locale.value, definitions);
        }

        if (config.DISCORD_BOT_SEND_COMMANDS_API) {
            log.debug('Sending commands to the API...');
            this.commandRest = new REST().setToken(config.DISCORD_BOT_TOKEN);
            try {
                await redisCache.subscribe('discord-bot:server-locale-updated', (serverId) => {
                    void this.refreshGuildCommands(serverId).catch((error: unknown) => {
                        log.warning(`Could not refresh slash commands for guild ${serverId}: ${error}`);
                    });
                });
                for (const guild of this.guilds.cache.values()) {
                    await this.registerCommandsForGuild(guild.id);
                }

                await this.commandRest.put(
                    Routes.applicationCommands(config.DISCORD_BOT_ID),
                    {body: []}
                );
                log.debug('Successfully sent commands.');
            } catch (error) {
                log.fatal(`Could not send commands to the API: ${error}`);
                throw error;
            }
        }

        return this.commandDefinitionsByLocale.get(DEFAULT_LOCALE)?.length ?? 0;
    }

    private async refreshGuildCommands(guildId: string): Promise<void>
    {
        await new model_servers().invalidateSettingsCache(guildId);
        await this.registerCommandsForGuild(guildId);
    }

    async registerCommandsForGuild(guildId: string): Promise<void>
    {
        if (!config.DISCORD_BOT_SEND_COMMANDS_API) {
            return;
        }

        const previousRegistration = this.guildCommandRegistrationQueue.get(guildId) ?? Promise.resolve();
        const registration = previousRegistration.then(
            () => this.registerCommandsForGuildNow(guildId),
            () => this.registerCommandsForGuildNow(guildId)
        );
        this.guildCommandRegistrationQueue.set(guildId, registration);

        try {
            await registration;
        } finally {
            if (this.guildCommandRegistrationQueue.get(guildId) === registration) {
                this.guildCommandRegistrationQueue.delete(guildId);
            }
        }
    }

    unregisterGuildCommands(guildId: string): void
    {
        this.registeredGuildLocales.delete(guildId);
        this.guildCommandRegistrationQueue.delete(guildId);
    }

    private async registerCommandsForGuildNow(guildId: string): Promise<void>
    {
        const settings = await new model_servers().getServerSettings(guildId);
        if (settings === false) {
            throw new Error(`Could not load locale settings for guild ${guildId}.`);
        }
        if (this.registeredGuildLocales.get(guildId) === settings.locale) {
            return;
        }

        const definitions = this.commandDefinitionsByLocale.get(settings.locale);
        if (!definitions || !this.commandRest) {
            throw new Error(`Commands are not loaded for locale ${settings.locale}.`);
        }

        await this.commandRest.put(
            Routes.applicationGuildCommands(config.DISCORD_BOT_ID, guildId),
            {body: definitions}
        );
        this.registeredGuildLocales.set(guildId, settings.locale);
    }

	async loadEvents()
	{
		const importPath = '#events/';
        const basePath = './src/controllers/events/';
		const eventsPath = fs.readdirSync(basePath);


		for (const eventName of eventsPath) {
			log.debug(`Loading event: ${eventName}`);
			let importFile = importPath + eventName;
			let event = await import(importFile);
			let eventClass = new event.default(this).init();
			log.debug(`Loaded event: ${eventName}`);
		}

		return eventsPath.length;
	}


    getCommandModal(commandName: string, modalName: string): appModalInterface
    {
        const command = this.commandsByLocale.get(lang.locale)?.get(commandName);
        const modal = command?.modals.get(modalName);
        if (!modal) {
            throw new Error(`Modal ${modalName} was not loaded for command ${commandName} in locale ${lang.locale}.`);
        }
        return modal;
    }
}
