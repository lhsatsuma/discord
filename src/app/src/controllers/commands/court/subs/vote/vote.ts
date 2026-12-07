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
import modelCourt, {type CourtVote} from '#models/community_court.ts';
import {refreshTrial} from '#commands/court/courtHelpers.ts';

export default class court_vote extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'court';
    name = 'vote';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_VOTE_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_VOTE_DESCRIPTION'))
            .addIntegerOption(option => option.setName('case').setDescription(lang.translate(this.parentName, 'SUBCMD_CASE_OPTION')).setMinValue(1).setRequired(true))
            .addStringOption(option => option.setName('choice').setDescription(lang.translate(this.parentName, 'SUBCMD_VOTE_OPTION_CHOICE')).setRequired(true).addChoices(
                {name: lang.translate(this.parentName, 'VOTE_OPTION_INNOCENT'), value: 'innocent'},
                {name: lang.translate(this.parentName, 'VOTE_OPTION_GUILTY'), value: 'guilty'},
                {name: lang.translate(this.parentName, 'VOTE_OPTION_ABSTAIN'), value: 'abstain'},
            ));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const model = new modelCourt();
        const courtCase = await model.get(interaction.guildId!, interaction.options.getInteger('case', true));
        if (!courtCase || courtCase.status !== 'voting') {
            await interaction.reply({content: lang.translate(this.parentName, 'VOTE_INELIGIBLE'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const choice = interaction.options.getString('choice', true) as CourtVote;
        const saved = await model.vote(courtCase, interaction.user.id, interaction.user.username, choice);
        if (!saved) {
            await interaction.reply({content: lang.translate(this.parentName, 'VOTE_REJECTED'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (interaction.guild) await refreshTrial(interaction.guild, courtCase, model);
        await interaction.reply({content: lang.translate(this.parentName, 'VOTE_RECORDED', [courtCase.case_number]), flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
