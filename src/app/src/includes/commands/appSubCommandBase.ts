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
import { MessageFlags, PermissionFlagsBits, type ChatInputCommandInteraction } from 'discord.js';
import { Pagination, type Options } from 'pagination.djs';
import type entryPointApp from '../../entryPointApp.ts';
import type appSubCommandInterface from '../../interfaces/appSubCommandInterface.ts';

export default class appSubCommandBase implements appSubCommandInterface
{
    main: entryPointApp;
    builded: any;
    parentName: string = '';
    name: string = '';
    cooldown = 0;
    deferBeforeExecute = true;
    deferEphemeral = false;
    inactive = false;
    commandLocaleName: string = '';
    fullCommandLocaleName: string = '';

    constructor(main: entryPointApp)
    {
        this.main = main;
        return this;
    }

    init()
    {
        this.commandLocaleName = lang.translate(this.parentName, 'SUBCMD_'+this.name.toUpperCase()+'_NAME');
        return this;
    }

    build(): any
    {
        return Promise.resolve(this);
    }

    async execute(_interaction: any): Promise<any>
    {
        return true;
    }

    async requireManageGuild(interaction: ChatInputCommandInteraction): Promise<boolean>
    {
        if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
            return true;
        }

        await interaction.reply({
            content: 'You need the Manage Server permission to use this action.',
            flags: [MessageFlags.Ephemeral]
        });
        return false;
    }

    buildPagination(interaction: ChatInputCommandInteraction, options: Partial<Options>)
    {
        const paginationInteraction = interaction as unknown as ConstructorParameters<typeof Pagination>[0];
        return new Pagination(paginationInteraction, options);
    }
}
