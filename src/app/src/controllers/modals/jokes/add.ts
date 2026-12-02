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

import { ModalSubmitInteraction, MessageFlags, LabelBuilder, TextInputBuilder, TextInputStyle, Colors, EmbedBuilder} from 'discord.js';
import lang from '#includes/lang.ts';
import appModalBase from '#includes/commands/appModalBase.ts';
import model_jokes from '#models/jokes.ts';
export default class modal_jokes_add extends appModalBase
{
    cooldown = 3;
    parentName = 'jokes';
    name = 'add';

    async buildComponents()
    {
        const modal = this.builded;
        if (!modal) {
            throw new Error('Jokes add modal must be initialized before building components.');
        }

        let textLabel = new LabelBuilder()
                .setLabel(lang.translate(this.parentName, `MODAL_${this.name.toUpperCase()}_COMPONENT_LABEL_CONTENT`))
                .setDescription(lang.translate(this.parentName, `MODAL_${this.name.toUpperCase()}_COMPONENT_DESCRIPTION_CONTENT`))
                .setTextInputComponent(
                    new TextInputBuilder()
                        .setCustomId(`${this.name}_content`)
                        .setStyle(TextInputStyle.Paragraph)
                        .setMaxLength(1_000)
                        .setMinLength(10)
                );
        modal.addLabelComponents(textLabel);
        return this;
    }

    async execute(interaction: ModalSubmitInteraction)
    {
        let content = interaction.fields.getTextInputValue(`${this.name}_content`);

        if (!interaction.guildId) {
            await interaction.reply({
                content: lang.translate('globals', 'CHANNEL_NOT_ALLOWED'),
                flags: [MessageFlags.Ephemeral]
            });
            return false;
        }

        const candidateUrl = content.startsWith('http') ? validHttpsUrl(content) : null;
        if (content.startsWith('http') && !candidateUrl) {
            await interaction.reply({
                content: 'Use a complete HTTPS URL or enter joke text.',
                flags: [MessageFlags.Ephemeral]
            });
            return false;
        }
        const imageUrl = candidateUrl ? directImageUrl(candidateUrl) : null;

        let jokeClass = new model_jokes();
        let result = await jokeClass.insert({
            locale: lang.locale,
            server: interaction.guildId,
            content: content,
            created_by: interaction.user.id
        });

        if(result == false){
            await interaction.reply({
                content: lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_ERROR`),
                flags: [MessageFlags.Ephemeral]
            });
            return false;
        }

        let replyData: Record<string, any> = {
            content: lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_SUCCESS`),
        };
        
        if(imageUrl){
            //It's image

            replyData.embeds = [new EmbedBuilder()
            .setColor(Colors.Blue)
            .setImage(imageUrl)];
        }else{
            //It's a text
            replyData.content += "\n\n"+content.replace(/\\n/g, '\n');
        }

        await interaction.reply({...replyData, allowedMentions: {parse: []}});
        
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
    const url = new URL(value);
    const isDiscordMedia = ['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname);
    const hasImageExtension = /\.(?:png|jpe?g|gif|webp|avif)$/i.test(url.pathname);
    return isDiscordMedia || hasImageExtension ? url.toString() : null;
}
