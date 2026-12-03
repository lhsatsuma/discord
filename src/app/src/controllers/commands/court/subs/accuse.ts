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
import modelCourt, {type CourtEvidenceInput} from '#models/community_court.ts';
import {refreshTrial} from '#commands/court/courtHelpers.ts';

export default class court_accuse extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'court';
    name = 'accuse';

    build()
    {
        const builder = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_ACCUSE_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_ACCUSE_DESCRIPTION'))
            .addIntegerOption(option => option.setName('case').setDescription(lang.translate(this.parentName, 'SUBCMD_CASE_OPTION')).setMinValue(1).setRequired(true))
            .addStringOption(option => option.setName('arguments').setDescription(lang.translate(this.parentName, 'SUBCMD_ACCUSE_OPTION_ARGUMENTS')).setMaxLength(1000).setRequired(true));
        for (let index = 1; index <= 2; index++) {
            builder.addStringOption(option => option
                .setName(`evidence${index}`)
                .setDescription(lang.translate(this.parentName, 'SUBCMD_ACCUSE_OPTION_EVIDENCE'))
                .setMaxLength(1000));
        }
        for (let index = 1; index <= 2; index++) {
            builder.addAttachmentOption(option => option
                .setName(`image${index}`)
                .setDescription(lang.translate(this.parentName, 'SUBCMD_ACCUSE_OPTION_IMAGE')));
        }
        this.builded = builder;
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const caseNumber = interaction.options.getInteger('case', true);
        const argumentsText = interaction.options.getString('arguments', true);
        const evidence: CourtEvidenceInput[] = [];
        for (let index = 1; index <= 2; index++) {
            const value = interaction.options.getString(`evidence${index}`)?.trim();
            if (!value) continue;
            if (/^https?:\/\//i.test(value)) {
                try {
                    const url = new URL(value);
                    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Unsupported evidence URL protocol.');
                    evidence.push({kind: 'link', content: url.toString()});
                } catch {
                    await interaction.reply({content: lang.translate(this.parentName, 'ACCUSE_EVIDENCE_INVALID'), flags: [MessageFlags.Ephemeral]});
                    return true;
                }
            } else {
                evidence.push({kind: 'text', content: value});
            }
        }
        for (let index = 1; index <= 2; index++) {
            const attachment = interaction.options.getAttachment(`image${index}`);
            if (!attachment) continue;
            if (!attachment.contentType?.startsWith('image/')) {
                await interaction.reply({content: lang.translate(this.parentName, 'ACCUSE_IMAGE_INVALID'), flags: [MessageFlags.Ephemeral]});
                return true;
            }
            evidence.push({kind: 'image', content: attachment.url});
        }
        const model = new modelCourt();
        const courtCase = await model.get(interaction.guildId!, caseNumber);
        if (!courtCase || courtCase.accuser_id !== interaction.user.id) {
            await interaction.reply({content: lang.translate(this.parentName, 'CASE_NOT_FOUND'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const existingTextLinks = courtCase.evidence.filter(item => item.kind === 'text' || item.kind === 'link').length;
        const existingImages = courtCase.evidence.filter(item => item.kind === 'image').length;
        const newTextLinks = evidence.filter(item => item.kind === 'text' || item.kind === 'link').length;
        const newImages = evidence.filter(item => item.kind === 'image').length;
        if (existingTextLinks + newTextLinks > 2 || existingImages + newImages > 2) {
            await interaction.reply({content: lang.translate(this.parentName, 'ACCUSE_EVIDENCE_LIMIT'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        const updated = await model.addAccusation(courtCase.id, interaction.user.id, argumentsText, evidence);
        if (!updated) {
            await interaction.reply({content: lang.translate(this.parentName, 'ACCUSE_NOT_OPEN'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (interaction.guild) await refreshTrial(interaction.guild, updated, model);
        await interaction.reply({content: lang.translate(this.parentName, 'ACCUSE_SAVED', [updated.case_number]), flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
