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
import modelCourt from '#models/community_court.ts';

export default class court_status extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'court';
    name = 'status';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_STATUS_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_STATUS_DESCRIPTION'))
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
        if (courtCase.status === 'awaiting_accusation' || courtCase.status === 'awaiting_defense') {
            const content = await model.isParticipant(courtCase.id, interaction.user.id)
                ? lang.translate(this.parentName, 'STATUS_PRIVATE_PARTICIPANT', [courtCase.case_number])
                : lang.translate(this.parentName, 'STATUS_PENDING', [courtCase.case_number]);
            await interaction.reply({content, flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (courtCase.status === 'voting') {
            const endTime = Math.floor(new Date(courtCase.voting_ends_at!).getTime() / 1000);
            await interaction.reply({content: lang.translate(this.parentName, 'STATUS_VOTING', [courtCase.case_number, courtCase.accuser_id, courtCase.accused_id, endTime]), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (courtCase.status === 'declined') {
            await interaction.reply({content: lang.translate(this.parentName, 'STATUS_DECLINED', [courtCase.case_number]), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (courtCase.status === 'cancelled') {
            await interaction.reply({content: lang.translate(this.parentName, 'STATUS_CANCELLED', [courtCase.case_number]), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const verdict = courtCase.verdict
            ? lang.translate(this.parentName, `VERDICT_${courtCase.verdict.toUpperCase()}`)
            : lang.translate(this.parentName, 'STATUS_NO_VERDICT');
        await interaction.reply({content: lang.translate(this.parentName, 'STATUS_CLOSED', [courtCase.case_number, verdict]), flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
