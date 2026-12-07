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

import type { ChatInputCommandInteraction, Collection, SlashCommandBuilder } from 'discord.js';
import type entryPointApp from '#src/entryPointApp.ts';
import type { Options } from 'pagination.djs';
import type appModalInterface from '#interfaces/appModalInterface.ts';
import type buttonInteractionInterface from '#interfaces/buttonInteractionInterface.ts';

export default interface appCommandInterface
{
    main: entryPointApp;
    builded: SlashCommandBuilder | null;
    name: string;
    hasSubcommands: boolean;
    cooldown: number;
    deferBeforeExecute: boolean;
    deferEphemeral: boolean;
    inactive: boolean;
    commandLocaleName: string;
    fullCommandLocaleName: string;
    subcommands: any[];
    modals: Collection<string, appModalInterface>;
    buttons: Collection<string, buttonInteractionInterface>;
    init(): this;
    build(): Promise<any>;
    buildModals(): Promise<any>;
    buildButtons(): Promise<this>;
    execute(interaction: ChatInputCommandInteraction): Promise<any>;
    buildSubCommands(): Promise<this>;
    buildPagination(interaction: ChatInputCommandInteraction, options: Partial<Options>): any;
}
