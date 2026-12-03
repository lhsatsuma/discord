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

import {MessageFlags, PermissionFlagsBits, SlashCommandSubcommandBuilder, type ChatInputCommandInteraction} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import modelCourt from '#models/community_court.ts';
import {refreshTrial} from '#commands/court/courtHelpers.ts';

export default class court_close extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'court';
    name = 'close';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_CLOSE_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_CLOSE_DESCRIPTION'))
            .addIntegerOption(option => option.setName('case').setDescription(lang.translate(this.parentName, 'SUBCMD_CASE_OPTION')).setMinValue(1).setRequired(true))
            .addStringOption(option => option.setName('reason').setDescription(lang.translate(this.parentName, 'SUBCMD_CLOSE_OPTION_REASON')).setMaxLength(500));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const model = new modelCourt();
        const courtCase = await model.get(interaction.guildId!, interaction.options.getInteger('case', true));
        if (!courtCase) {
            await interaction.reply({content: lang.translate(this.parentName, 'CASE_NOT_FOUND'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (courtCase.status !== 'voting') {
            await interaction.reply({content: lang.translate(this.parentName, 'CLOSE_NOT_VOTING'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const isAdmin = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ?? false;
        if (!isAdmin && courtCase.accuser_id !== interaction.user.id) {
            await interaction.reply({content: lang.translate(this.parentName, 'CLOSE_FORBIDDEN'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const updated = await model.closeWithCurrentVotes(courtCase.id, interaction.options.getString('reason'));
        if (!updated) {
            await interaction.reply({content: lang.translate(this.parentName, 'CLOSE_NOT_VOTING'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (interaction.guild) await refreshTrial(interaction.guild, updated, model);
        const verdict = lang.translate(this.parentName, `VERDICT_${updated.verdict?.toUpperCase() ?? 'TIE'}`);
        await interaction.reply({content: lang.translate(this.parentName, 'CLOSED', [updated.case_number, verdict]), flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
