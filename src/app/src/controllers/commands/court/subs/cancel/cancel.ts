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

export default class court_cancel extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'court';
    name = 'cancel';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_CANCEL_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_CANCEL_DESCRIPTION'))
            .addIntegerOption(option => option.setName('case').setDescription(lang.translate(this.parentName, 'SUBCMD_CASE_OPTION')).setMinValue(1).setRequired(true))
            .addStringOption(option => option.setName('reason').setDescription(lang.translate(this.parentName, 'SUBCMD_CANCEL_OPTION_REASON')).setMaxLength(500));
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
        const isAdmin = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ?? false;
        if (courtCase.accuser_id !== interaction.user.id && !isAdmin) {
            await interaction.reply({content: lang.translate(this.parentName, 'CANCEL_FORBIDDEN'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const changed = await model.cancel(courtCase.id, 'cancelled', null, interaction.options.getString('reason'));
        if (changed && interaction.guild) {
            const updated = await model.getById(courtCase.id);
            if (updated) await refreshTrial(interaction.guild, updated, model);
        }
        await interaction.reply({content: lang.translate(this.parentName, changed ? 'CANCELLED' : 'CASE_NOT_FOUND', [courtCase.case_number]), flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
