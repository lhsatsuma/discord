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

import {Events, MessageFlags} from 'discord.js';
import type entryPointApp from '#src/entryPointApp.ts';
import lang, {DEFAULT_LOCALE} from '#includes/lang.ts';
import log from '#includes/log.ts';
import model_servers from '#models/server.ts';
import modelCourt, {type CourtVote} from '#models/community_court.ts';
import {refreshTrial} from '#commands/court/courtHelpers.ts';

export default class CourtVoteButtons
{
    private readonly main: entryPointApp;

    constructor(main: entryPointApp)
    {
        this.main = main;
    }

    init(): void
    {
        this.main.on(Events.InteractionCreate, async interaction => {
            if (!interaction.isButton() || !interaction.customId.startsWith('court:')) return;
            const [, caseId, vote] = interaction.customId.split(':');
            if (!caseId || !['innocent', 'guilty', 'abstain'].includes(vote) || !interaction.guildId || !interaction.guild) {
                await interaction.reply({content: lang.translate('court', 'VOTE_INVALID'), flags: [MessageFlags.Ephemeral]});
                return;
            }
            const guild = interaction.guild;
            const settings = await new model_servers().getServerSettings(interaction.guildId);
            await lang.runWithLocale(settings === false ? DEFAULT_LOCALE : settings.locale, async () => {
                try {
                    const model = new modelCourt();
                    const courtCase = await model.getById(caseId);
                    if (!courtCase || courtCase.server !== interaction.guildId || courtCase.status !== 'voting') {
                        await interaction.reply({content: lang.translate('court', 'VOTE_INELIGIBLE'), flags: [MessageFlags.Ephemeral]});
                        return;
                    }
                    const saved = await model.vote(courtCase, interaction.user.id, interaction.user.username, vote as CourtVote);
                    if (!saved) {
                        await interaction.reply({content: lang.translate('court', 'VOTE_REJECTED'), flags: [MessageFlags.Ephemeral]});
                        return;
                    }
                    await refreshTrial(guild, courtCase, model);
                    await interaction.reply({content: lang.translate('court', 'VOTE_RECORDED', [courtCase.case_number]), flags: [MessageFlags.Ephemeral]});
                } catch (error) {
                    log.warning(`Could not record Community Court button vote: ${error}`);
                    if (!interaction.replied) await interaction.reply({content: lang.translate('globals', 'CMD_ERROR'), flags: [MessageFlags.Ephemeral]});
                }
            });
        });
    }
}
