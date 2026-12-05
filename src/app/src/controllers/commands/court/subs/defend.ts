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

import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
    MessageFlags,
    SlashCommandSubcommandBuilder,
    type ButtonInteraction,
    type ChatInputCommandInteraction,
} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import model_servers from '#models/server.ts';
import modelCourt from '#models/community_court.ts';
import {refreshTrial} from '#commands/court/courtHelpers.ts';

export default class court_defend extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'court';
    name = 'defend';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_DEFEND_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_DEFEND_DESCRIPTION'))
            .addIntegerOption(option => option.setName('case').setDescription(lang.translate(this.parentName, 'SUBCMD_CASE_OPTION')).setMinValue(1).setRequired(true))
            .addStringOption(option => option.setName('statement').setDescription(lang.translate(this.parentName, 'SUBCMD_DEFEND_OPTION_STATEMENT')).setMaxLength(1000));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const serverId = interaction.guildId!;
        const caseNumber = interaction.options.getInteger('case', true);
        const statement = interaction.options.getString('statement')?.trim() ?? '';
        const model = new modelCourt();
        const courtCase = await model.get(serverId, caseNumber);
        if (!courtCase || courtCase.accused_id !== interaction.user.id || !['awaiting_accusation', 'awaiting_defense'].includes(courtCase.status)) {
            await interaction.reply({content: lang.translate(this.parentName, 'DEFEND_NOT_FOUND'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (!statement) {
            const confirmId = `court-defend:${interaction.id}:confirm`;
            const keepOpenId = `court-defend:${interaction.id}:keep-open`;
            const confirmation = new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder()
                    .setCustomId(confirmId)
                    .setLabel(lang.translate(this.parentName, 'DEFEND_DECLINE_CONFIRM'))
                    .setStyle(ButtonStyle.Danger),
                new ButtonBuilder()
                    .setCustomId(keepOpenId)
                    .setLabel(lang.translate(this.parentName, 'DEFEND_DECLINE_KEEP_OPEN'))
                    .setStyle(ButtonStyle.Secondary)
            );
            await interaction.reply({
                content: lang.translate(this.parentName, 'DEFEND_DECLINE_CONFIRM_PROMPT', [courtCase.case_number]),
                components: [confirmation],
            });
            const message = await interaction.fetchReply();
            let response: ButtonInteraction;
            try {
                response = await message.awaitMessageComponent({
                    componentType: ComponentType.Button,
                    filter: component => component.user.id === interaction.user.id
                        && (component.customId === confirmId || component.customId === keepOpenId),
                    time: 60_000,
                });
            } catch {
                await interaction.editReply({
                    content: lang.translate(this.parentName, 'DEFEND_DECLINE_CONFIRM_EXPIRED', [courtCase.case_number]),
                    components: [],
                });
                return true;
            }
            await response.deferUpdate();
            if (response.customId === keepOpenId) {
                await interaction.editReply({
                    content: lang.translate(this.parentName, 'DEFEND_DECLINE_CONFIRM_CANCELLED', [courtCase.case_number]),
                    components: [],
                });
                return true;
            }

            const declined = await model.decline(courtCase.id, interaction.user.id);
            if (declined) {
                const updated = await model.getById(courtCase.id);
                if (updated && interaction.guild) await refreshTrial(interaction.guild, updated, model);
            }
            await interaction.editReply({
                content: lang.translate(this.parentName, declined ? 'DEFEND_DECLINED' : 'DEFEND_NOT_FOUND', [courtCase.case_number]),
                components: [],
            });
            return true;
        }
        if (courtCase.status !== 'awaiting_defense') {
            await interaction.reply({content: lang.translate(this.parentName, 'DEFEND_WAITING'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        const settings = await new model_servers().getServerSettings(serverId);
        if (settings === false) {
            await interaction.reply({content: lang.translate('globals', 'DB_ERROR'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const updated = await model.addDefense(courtCase.id, interaction.user.id, statement, settings.court_vote_hours);
        if (!updated || updated.status !== 'voting') {
            await interaction.reply({content: lang.translate(this.parentName, 'DEFEND_SAVE_FAILED'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (!settings.court_channel_id || !interaction.guild) {
            await model.abortVoting(updated.id);
            await interaction.reply({content: lang.translate(this.parentName, 'TRIAL_CHANNEL_FAILED'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        try {
            if (!await refreshTrial(interaction.guild, updated, model)) {
                await model.abortVoting(updated.id);
                await interaction.reply({content: lang.translate(this.parentName, 'TRIAL_CHANNEL_FAILED'), flags: [MessageFlags.Ephemeral]});
                return true;
            }
        } catch (error) {
            await model.abortVoting(updated.id);
            throw error;
        }

        await interaction.reply({content: lang.translate(this.parentName, 'DEFEND_SAVED', [updated.case_number]), flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
