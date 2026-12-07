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
    LabelBuilder,
    MessageFlags,
    TextInputBuilder,
    TextInputStyle,
    type ModalSubmitInteraction,
} from 'discord.js';
import appModalBase from '#includes/commands/appModalBase.ts';
import lang from '#includes/lang.ts';
import model_servers from '#models/server.ts';
import modelCourt from '#models/community_court.ts';
import {refreshTrial} from '#commands/court/courtHelpers.ts';
import {registerButtonSession} from '#includes/buttonSessions.ts';

export default class modal_court_defend extends appModalBase
{
    parentName = 'court';
    name = 'defend';

    async build()
    {
        if (!this.builded) throw new Error('Court defense modal must be initialized before building components.');
        this.builded.addLabelComponents(new LabelBuilder()
            .setLabel(lang.translate(this.parentName, 'MODAL_DEFEND_ARGUMENTS_LABEL'))
            .setDescription(lang.translate(this.parentName, 'MODAL_DEFEND_ARGUMENTS_DESCRIPTION'))
            .setTextInputComponent(new TextInputBuilder()
                .setCustomId('defend_arguments')
                .setStyle(TextInputStyle.Paragraph)
                .setMaxLength(1000)
                .setRequired(false)));
        return this;
    }

    async execute(interaction: ModalSubmitInteraction)
    {
        await interaction.deferReply({flags: [MessageFlags.Ephemeral]});
        const [, rawCaseNumber] = interaction.customId.split(':');
        const caseNumber = Number(rawCaseNumber);
        if (!interaction.guildId || !Number.isSafeInteger(caseNumber) || caseNumber < 1) {
            await interaction.editReply({content: lang.translate(this.parentName, 'CASE_NOT_FOUND')});
            return true;
        }

        const model = new modelCourt();
        const courtCase = await model.get(interaction.guildId, caseNumber);
        if (!courtCase || courtCase.accused_id !== interaction.user.id || !['awaiting_accusation', 'awaiting_defense'].includes(courtCase.status)) {
            await interaction.editReply({content: lang.translate(this.parentName, 'DEFEND_NOT_FOUND')});
            return true;
        }

        const statement = interaction.fields.getTextInputValue('defend_arguments').trim();
        if (!statement) {
            await this.confirmDecline(interaction, courtCase.case_number, courtCase.id, model);
            return true;
        }
        if (courtCase.status !== 'awaiting_defense') {
            await interaction.editReply({content: lang.translate(this.parentName, 'DEFEND_WAITING')});
            return true;
        }

        const settings = await new model_servers().getServerSettings(interaction.guildId);
        if (settings === false) {
            await interaction.editReply({content: lang.translate('globals', 'DB_ERROR')});
            return true;
        }
        const updated = await model.addDefense(courtCase.id, interaction.user.id, statement, settings.court_vote_hours);
        if (!updated || updated.status !== 'voting') {
            await interaction.editReply({content: lang.translate(this.parentName, 'DEFEND_SAVE_FAILED')});
            return true;
        }
        if (!settings.court_channel_id || !interaction.guild) {
            await model.abortVoting(updated.id);
            await interaction.editReply({content: lang.translate(this.parentName, 'TRIAL_CHANNEL_FAILED')});
            return true;
        }
        try {
            if (!await refreshTrial(interaction.guild, updated, model)) {
                await model.abortVoting(updated.id);
                await interaction.editReply({content: lang.translate(this.parentName, 'TRIAL_CHANNEL_FAILED')});
                return true;
            }
        } catch (error) {
            await model.abortVoting(updated.id);
            throw error;
        }

        await interaction.editReply({content: lang.translate(this.parentName, 'DEFEND_SAVED', [updated.case_number])});
        return true;
    }

    private async confirmDecline(interaction: ModalSubmitInteraction, caseNumber: number, caseId: string, model: modelCourt): Promise<void>
    {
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
        let resolved = false;
        let timeout: NodeJS.Timeout | null = null;
        let unregisterSession = () => {};
        const finish = (): boolean => {
            if (resolved) return false;
            resolved = true;
            if (timeout) clearTimeout(timeout);
            unregisterSession();
            return true;
        };
        unregisterSession = registerButtonSession(interaction.id, async response => {
            if (resolved) {
                await response.reply({content: lang.translate(this.parentName, 'DEFEND_DECLINE_CONFIRM_EXPIRED', [caseNumber]), flags: [MessageFlags.Ephemeral]});
                return;
            }
            if (response.user.id !== interaction.user.id) {
                await response.reply({content: lang.translate(this.parentName, 'DEFEND_DECLINE_NOT_OWNER'), flags: [MessageFlags.Ephemeral]});
                return;
            }
            await response.deferUpdate();
            if (!finish()) return;
            if (response.customId === keepOpenId) {
                await interaction.editReply({
                    content: lang.translate(this.parentName, 'DEFEND_DECLINE_CONFIRM_CANCELLED', [caseNumber]),
                    components: [],
                });
                return;
            }

            const declined = await model.decline(caseId, interaction.user.id);
            if (declined) {
                const updated = await model.getById(caseId);
                if (updated && interaction.guild) await refreshTrial(interaction.guild, updated, model);
            }
            await interaction.editReply({
                content: lang.translate(this.parentName, declined ? 'DEFEND_DECLINED' : 'DEFEND_NOT_FOUND', [caseNumber]),
                components: [],
            });
        });
        await interaction.editReply({
            content: lang.translate(this.parentName, 'DEFEND_DECLINE_CONFIRM_PROMPT', [caseNumber]),
            components: [confirmation],
        });
        if (!resolved) {
            timeout = setTimeout(async () => {
                if (!finish()) return;
                await interaction.editReply({
                    content: lang.translate(this.parentName, 'DEFEND_DECLINE_CONFIRM_EXPIRED', [caseNumber]),
                    components: [],
                });
            }, 60_000);
        }
    }
}
