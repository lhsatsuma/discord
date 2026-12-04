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

import {Colors, EmbedBuilder, SlashCommandSubcommandBuilder, type ChatInputCommandInteraction} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';

export default class blackjack_help extends appSubCommandBase
{
    parentName = 'blackjack';
    name = 'help';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_HELP_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_HELP_DESCRIPTION'));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction): Promise<boolean>
    {
        const embed = new EmbedBuilder()
            .setColor(Colors.Blurple)
            .setTitle(lang.translate(this.parentName, 'HELP_TITLE'))
            .setDescription(lang.translate(this.parentName, 'HELP_DESCRIPTION'))
            .addFields(
                {
                    name: lang.translate(this.parentName, 'HELP_BETS_TITLE'),
                    value: lang.translate(this.parentName, 'HELP_BETS_VALUE'),
                    inline: false,
                },
                {
                    name: lang.translate(this.parentName, 'HELP_TURN_TITLE'),
                    value: lang.translate(this.parentName, 'HELP_TURN_VALUE'),
                    inline: false,
                },
                {
                    name: lang.translate(this.parentName, 'HELP_PAYOUT_TITLE'),
                    value: lang.translate(this.parentName, 'HELP_PAYOUT_VALUE'),
                    inline: false,
                },
                {
                    name: lang.translate(this.parentName, 'HELP_TIMEOUT_TITLE'),
                    value: lang.translate(this.parentName, 'HELP_TIMEOUT_VALUE'),
                    inline: false,
                }
            );
        await interaction.reply({embeds: [embed]});
        return true;
    }
}
