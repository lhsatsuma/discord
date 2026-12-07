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

import lang from '#includes/lang.ts';
import fs from 'fs';
import log from '#includes/log.ts';
import type entryPointApp from '#src/entryPointApp.ts';
import { Collection, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { Pagination, type Options } from 'pagination.djs';
import type appCommandInterface from '#interfaces/appCommandInterface.ts';
import type appModalInterface from '#interfaces/appModalInterface.ts';
import type buttonInteractionInterface from '#interfaces/buttonInteractionInterface.ts';

export default class appCommandBase implements appCommandInterface
{
    main: entryPointApp;
    builded: SlashCommandBuilder | null = null;
    name: string = '';
    hasSubcommands: boolean = false;
    cooldown: number = 0;
    deferBeforeExecute: boolean = true;
    deferEphemeral: boolean = false;
    inactive: boolean = false;
    commandLocaleName: string= '';
    fullCommandLocaleName: string= '';
    subcommands: any[] = [];
    modals = new Collection<string, appModalInterface>();
    buttons = new Collection<string, buttonInteractionInterface>();

    constructor(main: entryPointApp)
    {
        this.main = main;
        return this;
    }

    init()
    {
        this.commandLocaleName = lang.translate(this.name, 'CMD_'+this.name.toUpperCase()+'_NAME');
        this.fullCommandLocaleName = this.commandLocaleName;
        return this;
    }

    async build()
    {
        log.debug(`Loading command: ${this.commandLocaleName}`);
        await this.buildSubCommands();
        log.debug(`Loaded command: ${this.commandLocaleName}`);
        return this;
    }

    async execute(_interaction: any): Promise<any>
    {
        return true;
    }

    async buildSubCommands()
    {
        if(this.hasSubcommands){
            const basePath = './src/controllers/commands/'+this.constructor.name+'/subs/';
            if (!fs.existsSync(basePath)) return this;
            const subcommandDirectories = fs.readdirSync(basePath, {withFileTypes: true})
                .filter(entry => entry.isDirectory());

            for (const subcommandDirectory of subcommandDirectories){
                const subcommandName = subcommandDirectory.name;
                const subcommandPath = `${basePath}${subcommandName}/${subcommandName}.ts`;
                if (!fs.existsSync(subcommandPath)) {
                    throw new Error(`Subcommand ${subcommandName} does not have its required module: ${subcommandPath}`);
                }
                const importFile = `#commands/${this.constructor.name}/subs/${subcommandName}/${subcommandName}.ts`;
                const subCommand = await import(importFile);
                const subCommandClass = new subCommand.default(this.main).init();
                await subCommandClass.build();

                log.debug(`Loading subcommand: ${subCommandClass.commandLocaleName}`);

                this.builded?.addSubcommand(subCommandClass.builded);
                this.subcommands[subCommandClass.commandLocaleName] = subCommandClass;
            }
        }
        return this;
    }


    async buildModals(): Promise<any>
    {
        const commandName = this.constructor.name;
        await this.loadModalsFromDirectory(
            `./src/controllers/commands/${commandName}/modals/`,
            `#commands/${commandName}/modals/`
        );

        const subcommandsPath = `./src/controllers/commands/${commandName}/subs/`;
        if (!fs.existsSync(subcommandsPath)) return this;
        for (const subcommandDirectory of fs.readdirSync(subcommandsPath, {withFileTypes: true})) {
            if (!subcommandDirectory.isDirectory()) continue;
            const subcommandName = subcommandDirectory.name;
            await this.loadModalsFromDirectory(
                `${subcommandsPath}${subcommandName}/modals/`,
                `#commands/${commandName}/subs/${subcommandName}/modals/`
            );
        }
        return this;
    }

    private async loadModalsFromDirectory(basePath: string, importPath: string): Promise<void>
    {
        if (!fs.existsSync(basePath)) return;
        const modalFiles = fs.readdirSync(basePath).filter(fileName => fileName.endsWith('.ts'));
        for (const modalFile of modalFiles) {
            const modalModule = await import(importPath + modalFile);
            const modal = new modalModule.default(this.main).init();
            if (modal.inactive) continue;
            await modal.build();
            if (this.modals.has(modal.name)) {
                throw new Error(`Duplicate modal action "${modal.name}" in command ${this.name}.`);
            }
            log.debug(`Loading modal: ${modal.name}`);
            this.modals.set(modal.name, modal);
        }
    }

    async buildButtons(): Promise<this>
    {
        const commandName = this.constructor.name;
        await this.loadButtonsFromDirectory(
            `./src/controllers/commands/${commandName}/buttons/`,
            `#commands/${commandName}/buttons/`
        );

        const subcommandsPath = `./src/controllers/commands/${commandName}/subs/`;
        if (!fs.existsSync(subcommandsPath)) return this;
        for (const subcommandDirectory of fs.readdirSync(subcommandsPath, {withFileTypes: true})) {
            if (!subcommandDirectory.isDirectory()) continue;
            const subcommandName = subcommandDirectory.name;
            await this.loadButtonsFromDirectory(
                `${subcommandsPath}${subcommandName}/buttons/`,
                `#commands/${commandName}/subs/${subcommandName}/buttons/`
            );
        }
        return this;
    }

    private async loadButtonsFromDirectory(basePath: string, importPath: string): Promise<void>
    {
        if (!fs.existsSync(basePath)) return;
        for (const buttonFile of fs.readdirSync(basePath)) {
            if (!buttonFile.endsWith('.ts')) continue;
            const buttonModule = await import(importPath + buttonFile);
            const button = new buttonModule.default(this.main).init();
            if (button.inactive) continue;
            if (!button.buttonID || this.buttons.has(button.buttonID)) {
                throw new Error(`Button handler ID "${button.buttonID}" is missing or duplicated in command ${this.name}.`);
            }
            this.buttons.set(button.buttonID, button);
            log.debug(`Loaded button handler: ${button.buttonID}`);
        }
    }

    buildPagination(interaction: ChatInputCommandInteraction, options: Partial<Options>)
    {
        const paginationInteraction = interaction as unknown as ConstructorParameters<typeof Pagination>[0];
        return new Pagination(paginationInteraction, options);
    }
}
