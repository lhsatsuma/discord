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

import {FileUploadBuilder, LabelBuilder, MessageFlags, TextInputBuilder, TextInputStyle, type ModalSubmitInteraction} from 'discord.js';
import appModalBase from '#includes/commands/appModalBase.ts';
import lang from '#includes/lang.ts';
import model_servers from '#models/server.ts';
import modelCourt, {type CourtEvidenceInput} from '#models/community_court.ts';
import {publishCaseNotice} from '#commands/court/courtHelpers.ts';

export default class modal_court_open extends appModalBase
{
    parentName = 'court';
    name = 'open';

    async buildComponents()
    {
        if (!this.builded) throw new Error('Court open modal must be initialized before building components.');
        this.builded
            .addLabelComponents(new LabelBuilder()
                .setLabel(lang.translate(this.parentName, 'MODAL_OPEN_ACCUSATION_LABEL'))
                .setTextInputComponent(new TextInputBuilder()
                    .setCustomId('open_accusation')
                    .setStyle(TextInputStyle.Paragraph)
                    .setMinLength(1)
                    .setMaxLength(1000)
                    .setRequired(true)))
            .addLabelComponents(new LabelBuilder()
                .setLabel(lang.translate(this.parentName, 'MODAL_OPEN_EVIDENCE_TEXT_1_LABEL'))
                .setTextInputComponent(new TextInputBuilder()
                    .setCustomId('open_evidence_text_1')
                    .setStyle(TextInputStyle.Paragraph)
                    .setMaxLength(1000)
                    .setRequired(false)))
            .addLabelComponents(new LabelBuilder()
                .setLabel(lang.translate(this.parentName, 'MODAL_OPEN_EVIDENCE_TEXT_2_LABEL'))
                .setTextInputComponent(new TextInputBuilder()
                    .setCustomId('open_evidence_text_2')
                    .setStyle(TextInputStyle.Paragraph)
                    .setMaxLength(1000)
                    .setRequired(false)))
            .addLabelComponents(new LabelBuilder()
                .setLabel(lang.translate(this.parentName, 'MODAL_OPEN_EVIDENCE_IMAGES_LABEL'))
                .setFileUploadComponent(new FileUploadBuilder()
                    .setCustomId('open_evidence_images')
                    .setRequired(false)
                    .setMinValues(0)
                    .setMaxValues(2)));
        return this;
    }

    async execute(interaction: ModalSubmitInteraction)
    {
        await interaction.deferReply({flags: [MessageFlags.Ephemeral]});
        const [, accusedId] = interaction.customId.split(':');
        const guild = interaction.guild;
        if (!interaction.guildId || !guild || !accusedId || accusedId === interaction.user.id) {
            await interaction.editReply({content: lang.translate(this.parentName, 'OPEN_INVALID_MEMBER')});
            return true;
        }

        const accused = await guild.members.fetch(accusedId).catch(() => null);
        if (!accused || accused.user.bot) {
            await interaction.editReply({content: lang.translate(this.parentName, 'OPEN_INVALID_MEMBER')});
            return true;
        }

        const settings = await new model_servers().getServerSettings(interaction.guildId);
        if (settings === false) {
            await interaction.editReply({content: lang.translate('globals', 'DB_ERROR')});
            return true;
        }
        if (!settings.court_channel_id) {
            await interaction.editReply({content: lang.translate(this.parentName, 'OPEN_CHANNEL_UNSET')});
            return true;
        }

        const accusation = interaction.fields.getTextInputValue('open_accusation').trim();
        const evidence: CourtEvidenceInput[] = [];
        for (const field of ['open_evidence_text_1', 'open_evidence_text_2']) {
            const value = interaction.fields.getTextInputValue(field).trim();
            if (!value) continue;
            if (/^https?:\/\//i.test(value)) {
                try {
                    const url = new URL(value);
                    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) throw new Error('Invalid evidence URL.');
                    evidence.push({kind: 'link', content: url.toString()});
                } catch {
                    await interaction.reply({content: lang.translate(this.parentName, 'ACCUSE_EVIDENCE_INVALID'), flags: [MessageFlags.Ephemeral]});
                    return true;
                }
            } else {
                evidence.push({kind: 'text', content: value});
            }
        }

        const uploadedFiles = interaction.fields.getUploadedFiles('open_evidence_images', false);
        for (const attachment of uploadedFiles?.values() ?? []) {
            if (!attachment.contentType?.startsWith('image/')) {
                await interaction.reply({content: lang.translate(this.parentName, 'ACCUSE_IMAGE_INVALID'), flags: [MessageFlags.Ephemeral]});
                return true;
            }
            evidence.push({kind: 'image', content: attachment.url});
        }

        const model = new modelCourt();
        const courtCase = await model.open(
            interaction.guildId,
            interaction.user.id,
            interaction.user.username,
            accused.id,
            accused.user.username,
            accusation,
            evidence
        );

        try {
            if (!await publishCaseNotice(guild, courtCase, settings.court_channel_id, model)) {
                await model.cancel(courtCase.id, 'cancelled');
                await interaction.editReply({content: lang.translate(this.parentName, 'OPEN_PUBLICATION_FAILED', [courtCase.case_number])});
                return true;
            }
        } catch (error) {
            await model.cancel(courtCase.id, 'cancelled');
            throw error;
        }

        await interaction.editReply({content: lang.translate(this.parentName, 'OPEN_SUCCESS', [courtCase.case_number])});
        return true;
    }
}
