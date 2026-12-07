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

import {Colors, EmbedBuilder, MessageFlags, SlashCommandSubcommandBuilder, type ChatInputCommandInteraction} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import modelCourt from '#models/community_court.ts';

export default class court_evidence extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'court';
    name = 'evidence';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_EVIDENCE_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_EVIDENCE_DESCRIPTION'))
            .addIntegerOption(option => option.setName('case').setDescription(lang.translate(this.parentName, 'SUBCMD_CASE_OPTION')).setMinValue(1).setRequired(true));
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
        if (!await model.isParticipant(courtCase.id, interaction.user.id)) {
            await interaction.reply({content: lang.translate(this.parentName, 'CASE_NOT_PARTICIPANT'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (!courtCase.evidence.length) {
            await interaction.reply({content: lang.translate(this.parentName, 'EVIDENCE_EMPTY', [courtCase.case_number]), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const embed = new EmbedBuilder()
            .setColor(Colors.Blurple)
            .setTitle(lang.translate(this.parentName, 'EVIDENCE_TITLE', [courtCase.case_number]))
            .addFields(...courtCase.evidence.map((item, index) => ({
                name: `${lang.translate(this.parentName, 'EVIDENCE_ITEM', [index + 1])} · ${lang.translate(this.parentName, `EVIDENCE_KIND_${item.kind.toUpperCase()}`)}`,
                value: item.kind === 'text' ? item.content.slice(0, 1024) : `<${item.content}>`,
            })));
        await interaction.reply({embeds: [embed], allowedMentions: {parse: []}, flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
