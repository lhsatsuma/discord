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

import { Colors, EmbedBuilder, MessageFlags, SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import lang from '#includes/lang.ts';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import model_jankenpon, { jankenponMoves, type jankenponMove, type jankenponResult } from '#models/jankenpon.ts';

const outcomeNames: Record<jankenponResult, string> = {
    win: 'WINNED',
    lose: 'LOSE',
    draw: 'DRAW'
};

export default class jankenpon_status extends appSubCommandBase
{
    cooldown = 3;
    parentName = 'jankenpon';
    name = 'status';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_NAME`))
            .setDescription(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_DESCRIPTION`));

        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const serverId = interaction.guildId;
        if (!serverId) {
            await interaction.reply({
                content: lang.translate('globals', 'CHANNEL_NOT_ALLOWED'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        const stats = new model_jankenpon();
        const selected = await stats.selectActive({
            server: serverId,
            user_id: interaction.user.id
        });

        if (selected === false) {
            await interaction.reply({
                content: lang.translate('globals', 'DB_ERROR'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        if (!selected) {
            await interaction.reply({
                content: lang.translate(this.parentName, 'CMD_STATUS_NO_GAME'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        const totalPlayed = jankenponMoves.reduce(
            (total, move) => total + Number(stats[`played_${move}`] ?? 0),
            0
        );
        if (totalPlayed === 0) {
            await interaction.reply({
                content: lang.translate(this.parentName, 'CMD_STATUS_NO_GAME'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        const moveLabels: Record<jankenponMove, string> = {
            paper: 'PAPER',
            scissors: 'SCISSORS',
            rock: 'ROCK'
        };
        const orderedMoves: jankenponMove[] = ['paper', 'scissors', 'rock'];
        const quantityFields = orderedMoves.flatMap((move) => [
            {
                name: lang.translate(this.parentName, moveLabels[move]),
                value: String(stats[`played_${move}`] ?? 0),
                inline: true
            },
            ...(['win', 'lose', 'draw'] as const).map((outcome) => ({
                name: lang.translate(this.parentName, outcomeNames[outcome]),
                value: String(stats[`${outcome}_${move}`] ?? 0),
                inline: true
            }))
        ]);
        const percentageFields = orderedMoves.flatMap((move) => {
            const played = Number(stats[`played_${move}`] ?? 0);
            return [
                {
                    name: lang.translate(this.parentName, moveLabels[move]),
                    value: `${((played / totalPlayed) * 100).toFixed(2)}%`,
                    inline: true
                },
                ...(['win', 'lose', 'draw'] as const).map((outcome) => ({
                    name: lang.translate(this.parentName, outcomeNames[outcome]),
                    value: played
                        ? `${((Number(stats[`${outcome}_${move}`] ?? 0) / played) * 100).toFixed(2)}%`
                        : '0.00%',
                    inline: true
                }))
            ];
        });

        const embeds = [
            new EmbedBuilder()
                .setColor(Colors.Orange)
                .setTitle(lang.translate(this.parentName, 'CMD_STATUS_MEMBER', [interaction.user.username]))
                .setDescription(lang.translate(this.parentName, 'CMD_STATUS_AMOUNT'))
                .addFields(quantityFields),
            new EmbedBuilder()
                .setColor(Colors.Orange)
                .setTitle(lang.translate(this.parentName, 'CMD_STATUS_MEMBER', [interaction.user.username]))
                .setDescription(lang.translate(this.parentName, 'CMD_STATUS_PERCS'))
                .addFields(percentageFields)
        ];

        await interaction.reply({embeds});
        return true;
    }
}
