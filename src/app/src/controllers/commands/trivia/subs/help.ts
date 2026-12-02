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

import { ChatInputCommandInteraction, Colors, EmbedBuilder, MessageFlags, SlashCommandSubcommandBuilder } from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import model_servers from '#models/server.ts';
import model_trivia_categories from '#models/trivia_categories.ts';

export default class trivia_help extends appSubCommandBase
{
    parentName = 'trivia';
    name = 'help';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_HELP_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_HELP_DESCRIPTION'));

        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const serverId = interaction.guildId;
        if (!serverId) {
            await interaction.reply({
                content: lang.translate(this.parentName, 'HELP_SERVER_ONLY'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        const settings = await new model_servers().getServerSettings(serverId);
        if (settings === false) {
            await interaction.reply({
                content: lang.translate('globals', 'DB_ERROR'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        const categories = await new model_trivia_categories().listForServer(
            settings.locale,
            settings.trivia_categories
        );
        if (categories === false) {
            await interaction.reply({
                content: lang.translate('globals', 'DB_ERROR'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        const categoryList = categories.length
            ? categories.map(category => `• ${category.description}`).join('\n')
            : lang.translate(this.parentName, 'HELP_NO_CATEGORIES');
        const embed = new EmbedBuilder()
            .setColor(Colors.Blurple)
            .setTitle(lang.translate(this.parentName, 'HELP_TITLE'))
            .setDescription(lang.translate(this.parentName, 'HELP_DESCRIPTION'))
            .addFields(
                {
                    name: lang.translate(this.parentName, 'HELP_DAILY_LIMIT_TITLE'),
                    value: lang.translate(this.parentName, 'HELP_DAILY_LIMIT_VALUE', [settings.trivia_questions_per_day]),
                    inline: true
                },
                {
                    name: lang.translate(this.parentName, 'HELP_TIMER_TITLE'),
                    value: lang.translate(this.parentName, 'HELP_TIMER_VALUE'),
                    inline: true
                },
                {
                    name: lang.translate(this.parentName, 'HELP_CATEGORIES_TITLE'),
                    value: categoryList,
                    inline: false
                },
                {
                    name: lang.translate(this.parentName, 'HELP_DIFFICULTIES_TITLE'),
                    value: [1, 2, 3]
                        .map(level => lang.translate(this.parentName, `HELP_DIFFICULTY_${level}`))
                        .join('\n'),
                    inline: true
                },
                {
                    name: lang.translate(this.parentName, 'HELP_POINTS_TITLE'),
                    value: lang.translate(this.parentName, 'HELP_POINTS_VALUE'),
                    inline: true
                }
            );

        await interaction.reply({ embeds: [embed] });
        return true;
    }
}
