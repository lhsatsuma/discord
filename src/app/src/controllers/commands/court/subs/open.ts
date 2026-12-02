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
import {publishCaseNotice} from '#commands/court/courtHelpers.ts';

const DAILY_CASE_LIMIT = 2;

export default class court_open extends appSubCommandBase
{
    parentName = 'court';
    name = 'open';
    cooldown = 10;

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_OPEN_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_OPEN_DESCRIPTION'))
            .addUserOption(option => option.setName('member').setDescription(lang.translate(this.parentName, 'SUBCMD_OPEN_OPTION_MEMBER')).setRequired(true))
            .addStringOption(option => option.setName('accusation').setDescription(lang.translate(this.parentName, 'SUBCMD_OPEN_OPTION_ACCUSATION')).setRequired(true).setMaxLength(1000));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const serverId = interaction.guildId;
        const accused = interaction.options.getUser('member', true);
        const accusation = interaction.options.getString('accusation', true).trim();
        if (!serverId || accused.bot || accused.id === interaction.user.id) {
            await interaction.reply({content: lang.translate(this.parentName, 'OPEN_INVALID_MEMBER'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        const settings = await new model_servers().getServerSettings(serverId);
        if (settings === false) {
            await interaction.reply({content: lang.translate('globals', 'DB_ERROR'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (!settings.court_channel_id) {
            await interaction.reply({content: lang.translate(this.parentName, 'OPEN_CHANNEL_UNSET'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        const model = new modelCourt();
        let courtCase;
        try {
            courtCase = await model.open(serverId, interaction.user.id, interaction.user.username, accused.id, accused.username, accusation, DAILY_CASE_LIMIT);
        } catch (error) {
            if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'COURT_DAILY_LIMIT') {
                await interaction.reply({content: lang.translate(this.parentName, 'OPEN_DAILY_LIMIT'), flags: [MessageFlags.Ephemeral]});
                return true;
            }
            if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
                await interaction.reply({content: lang.translate(this.parentName, 'OPEN_DUPLICATE'), flags: [MessageFlags.Ephemeral]});
                return true;
            }
            throw error;
        }

        try {
            await accused.send(lang.translate(this.parentName, 'OPEN_INVITATION', [interaction.guild?.name ?? serverId, courtCase.case_number, accusation]));
        } catch {
            await model.cancel(courtCase.id, 'cancelled');
            await interaction.reply({content: lang.translate(this.parentName, 'OPEN_DM_FAILED'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        try {
            const published = interaction.guild
                ? await publishCaseNotice(interaction.guild, courtCase, settings.court_channel_id, model)
                : false;
            if (!published) {
                await model.cancel(courtCase.id, 'cancelled');
                await interaction.client.users.fetch(accused.id)
                    .then(user => user.send(lang.translate(this.parentName, 'OPEN_PUBLICATION_FAILED', [courtCase.case_number])))
                    .catch(() => null);
                await interaction.reply({content: lang.translate(this.parentName, 'OPEN_PUBLICATION_FAILED', [courtCase.case_number]), flags: [MessageFlags.Ephemeral]});
                return true;
            }
        } catch (error) {
            await model.cancel(courtCase.id, 'cancelled');
            throw error;
        }

        await interaction.reply({content: lang.translate(this.parentName, 'OPEN_SUCCESS', [courtCase.case_number]), flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
