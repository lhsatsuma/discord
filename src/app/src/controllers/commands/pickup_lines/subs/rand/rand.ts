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
import model_pickup_lines from '#models/pickup_lines.ts';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
export default class pickup_lines_rand extends appSubCommandBase
{
    cooldown = 3;
    parentName = 'pickup_lines';
    name = 'rand';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
        .setName(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_NAME`))
        .setDescription(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_DESCRIPTION`))
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_OPTION_USER`)));

        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        let pickup_lines = await model_pickup_lines.getRandom({locale: lang.locale, server: interaction.guildId ?? undefined});
        
        if(pickup_lines == false){
            await interaction.reply({
                content: lang.translate('globals', 'DB_ERROR'),
                flags: [MessageFlags.Ephemeral]
            });
            return false;
        }

        if(pickup_lines == null){
            await interaction.reply({
                content: lang.translate(this.parentName, 'NO_RECORDS'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        let user = interaction.options.getUser('user');
        let embedMsg = new EmbedBuilder()
        .setColor(Colors.Blue);
        let textRet = '';

        if(!!user){
            textRet += lang.translate(this.parentName, 'SUBCMD_RAND_SEND_USER', [interaction.user.id, user.id]);
        }

        const imageUrl = directImageUrl(pickup_lines.content);
        if(imageUrl){
            //It's image
            embedMsg.setImage(imageUrl);
        }else{
            //It's a text
            embedMsg.setTitle(pickup_lines.content.toString().slice(0, 256));
        }

        await interaction.reply({
            content: textRet,
            embeds: [embedMsg],
            allowedMentions: { parse: [], users: user ? [user.id] : [] }
        });
        return true;
    }
}

function validHttpsUrl(value: string): string | null
{
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && url.hostname ? url.toString() : null;
    } catch {
        return null;
    }
}

function directImageUrl(value: string): string | null
{
    const validatedUrl = validHttpsUrl(value);
    if (!validatedUrl) return null;
    const url = new URL(validatedUrl);
    const isDiscordMedia = ['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname);
    const hasImageExtension = /\.(?:png|jpe?g|gif|webp|avif)$/i.test(url.pathname);
    return isDiscordMedia || hasImageExtension ? url.toString() : null;
}
