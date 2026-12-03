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
import model_servers from '#models/server.ts';
import modelCourt from '#models/community_court.ts';
import {postReport} from '#commands/court/courtHelpers.ts';

export default class court_report extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'court';
    name = 'report';
    cooldown = 20;

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_REPORT_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_REPORT_DESCRIPTION'))
            .addIntegerOption(option => option.setName('case').setDescription(lang.translate(this.parentName, 'SUBCMD_CASE_OPTION')).setMinValue(1).setRequired(true))
            .addStringOption(option => option.setName('reason').setDescription(lang.translate(this.parentName, 'SUBCMD_REPORT_OPTION_REASON')).setMinLength(5).setMaxLength(1000).setRequired(true));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const model = new modelCourt();
        const courtCase = await model.get(interaction.guildId!, interaction.options.getInteger('case', true));
        if (!courtCase || (courtCase.status !== 'voting' && !(courtCase.status === 'closed' && courtCase.message_id))) {
            await interaction.reply({content: lang.translate(this.parentName, 'CASE_NOT_FOUND'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (await model.hasReported(courtCase.id, interaction.user.id)) {
            await interaction.reply({content: lang.translate(this.parentName, 'REPORT_DUPLICATE'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const settings = await new model_servers().getServerSettings(interaction.guildId!);
        const channelId = courtCase.channel_id || (settings === false ? null : settings.court_channel_id);
        if (!channelId || !interaction.guild) {
            await interaction.reply({content: lang.translate(this.parentName, 'REPORT_FAILED'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const reason = interaction.options.getString('reason', true);
        if (!await postReport(interaction.guild, channelId, courtCase, interaction.user.id, reason)) {
            await interaction.reply({content: lang.translate(this.parentName, 'REPORT_FAILED'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (!await model.report(courtCase, interaction.user.id, interaction.user.username, reason)) {
            await interaction.reply({content: lang.translate(this.parentName, 'REPORT_DUPLICATE'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        await interaction.reply({content: lang.translate(this.parentName, 'REPORT_SAVED', [courtCase.case_number]), flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
