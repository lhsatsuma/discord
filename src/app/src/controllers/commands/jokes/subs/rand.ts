/*
 * Copyright (C) 2025 Luis Satsuma
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 */

import { SlashCommandSubcommandBuilder, EmbedBuilder, MessageFlags, Colors, ChatInputCommandInteraction} from 'discord.js';
import lang from '#includes/lang.ts';
import model_jokes from '#models/jokes.ts';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
export default class jokes_rand extends appSubCommandBase
{
    cooldown = 3;
    parentName = 'jokes';
    name = 'rand';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
        .setName(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_NAME`))
        .setDescription(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_DESCRIPTION`));

        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        let jokeClass = new model_jokes();
        let jokes = await jokeClass.getRandom({locale: lang.locale, server: interaction.guildId ?? undefined});
        
        if(jokes == false){
            await interaction.reply({
                content: lang.translate('globals', 'DB_ERROR'),
                flags: [MessageFlags.Ephemeral]
            });
            return false;
        }

        if(jokes == null){
            await interaction.reply({
                content: lang.translate(this.parentName, 'NO_RECORDS'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        let replyData: Record<string, any> = {};

        const imageUrl = directImageUrl(jokes.content);
        if(imageUrl){
            //It's image

            replyData.embeds = [new EmbedBuilder()
            .setColor(Colors.Blue)
            .setImage(imageUrl)];
        }else{
            //It's a text
            replyData.content = jokes.content.replace(/\\n/g, '\n');
        }

        await interaction.reply({...replyData, allowedMentions: { parse: [] }});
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
