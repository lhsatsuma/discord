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

import {Colors, EmbedBuilder, MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction} from 'discord.js';
import appCommandBase from '#includes/commands/appCommandBase.ts';
import lang from '#includes/lang.ts';
import model_game_rankings from '#models/game_rankings.ts';

const medals = ['🥇', '🥈', '🥉'];

export default class ranking extends appCommandBase
{
    name = 'ranking';

    async build()
    {
        this.builded = new SlashCommandBuilder()
            .setName(lang.translate(this.name, 'CMD_RANKING_NAME'))
            .setDescription(lang.translate(this.name, 'CMD_RANKING_DESCRIPTION'));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction): Promise<boolean>
    {
        const serverId = interaction.guildId;
        if (!serverId) {
            await interaction.reply({content: lang.translate(this.name, 'RANKING_SERVER_ONLY'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const ranking = await new model_game_rankings().getRanking(serverId, interaction.user.id);
        if (ranking === false) {
            await interaction.reply({content: lang.translate('globals', 'DB_ERROR'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        const description = ranking.top.length
            ? ranking.top.map((member, index) => `${medals[index] ?? `**${index + 1}.**`} <@${member.user_id}> — **${member.points.toLocaleString(lang.locale, {maximumFractionDigits: 0})} ${lang.translate(this.name, 'RANKING_POINTS')}**`).join('\n')
            : lang.translate(this.name, 'RANKING_EMPTY');
        const footer = ranking.current.position > 10
            ? lang.translate(this.name, 'RANKING_YOUR_POSITION', [ranking.current.position, ranking.current.points.toLocaleString(lang.locale, {maximumFractionDigits: 0})])
            : lang.translate(this.name, 'RANKING_TOP_FOOTER');
        const embed = new EmbedBuilder().setColor(Colors.Blurple).setTitle(lang.translate(this.name, 'RANKING_TITLE')).setDescription(description).setFooter({text: footer});
        await interaction.reply({embeds: [embed], allowedMentions: {parse: []}});
        return true;
    }
}
