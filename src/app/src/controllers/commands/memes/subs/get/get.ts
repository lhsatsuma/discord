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

import { SlashCommandSubcommandBuilder, EmbedBuilder, MessageFlags, Colors, ChatInputCommandInteraction} from 'discord.js';
import lang from '#includes/lang.ts';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import model_memes from '#models/memes.ts';
export default class memes_get extends appSubCommandBase
{
    cooldown = 3;
    parentName = 'memes';
    name = 'get';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
        .setName(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_NAME`))
        .setDescription(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_DESCRIPTION`))
        .addStringOption(search =>
                search.setName('search')
                    .setDescription(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_OPTION_SEARCH`))
                    .setRequired(true)
        );

        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const searchStr = interaction.options.getString('search');
        if(!searchStr){
            return false;
        }


        let embedMsg = null;
        let meme = await model_memes.search({server: interaction.guild?.id}, searchStr);

        if(meme == false){
            await interaction.reply({
                content: lang.translate('globals', `DB_ERROR`),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        if(!meme){
            await interaction.reply({
                content: lang.translate(this.parentName, `NO_RECORDS`),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }
        
        embedMsg = {
            embeds: [
                new EmbedBuilder()
                .setColor('Random')
                .setImage(meme.content)
                .setFooter({
                    text: `#${meme.order_id} | ${meme.description}`
                })
                .setTimestamp(meme.created_at)
            ]
        };
        await interaction.reply(embedMsg);
        return true;
    }
}
