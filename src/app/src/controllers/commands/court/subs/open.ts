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

import {MessageFlags, SlashCommandSubcommandBuilder, type ChatInputCommandInteraction} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import modal_court_open from '#modals/court/open.ts';

export default class court_open extends appSubCommandBase
{
    deferBeforeExecute = false;
    parentName = 'court';
    name = 'open';
    cooldown = 10;

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_OPEN_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_OPEN_DESCRIPTION'))
            .addUserOption(option => option
                .setName('accused')
                .setDescription(lang.translate(this.parentName, 'SUBCMD_OPEN_OPTION_ACCUSED'))
                .setRequired(true));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const serverId = interaction.guildId;
        const accusedUser = interaction.options.getUser('accused', true);
        if (!serverId || !interaction.options.getMember('accused') || accusedUser.bot || accusedUser.id === interaction.user.id) {
            await interaction.reply({content: lang.translate(this.parentName, 'OPEN_INVALID_MEMBER'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        const modal = await new modal_court_open(this.main).init();
        if (!modal.builded) throw new Error('Court open modal was not built.');
        modal.builded.setCustomId(`${modal.commandName}:${accusedUser.id}`);
        await interaction.showModal(modal.builded);
        return true;
    }
}
