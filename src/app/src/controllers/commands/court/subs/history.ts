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

export default class court_history extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'court';
    name = 'history';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_HISTORY_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_HISTORY_DESCRIPTION'));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const cases = await new modelCourt().history(interaction.guildId!);
        const content = cases.length
            ? `${lang.translate(this.parentName, 'HISTORY_TITLE')}\n${cases.map(courtCase => {
                const status = lang.translate(this.parentName, `HISTORY_STATUS_${courtCase.status.toUpperCase()}`);
                const verdict = courtCase.verdict ? ` · ${lang.translate(this.parentName, `VERDICT_${courtCase.verdict.toUpperCase()}`)}` : '';
                return lang.translate(this.parentName, 'HISTORY_ROW', [courtCase.case_number, status + verdict, courtCase.accuser_id, courtCase.accused_id]);
            }).join('\n')}`
            : lang.translate(this.parentName, 'HISTORY_EMPTY');
        await interaction.reply({content: content.slice(0, 1900), flags: [MessageFlags.Ephemeral]});
        return true;
    }
}
