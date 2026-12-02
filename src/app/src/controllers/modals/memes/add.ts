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

import { ModalSubmitInteraction, EmbedBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, FileUploadBuilder, MessageFlags} from 'discord.js';
import lang from '#includes/lang.ts';
import log from '#includes/log.ts';
import appModalBase from '#includes/commands/appModalBase.ts';
import model_memes from '#models/memes.ts';
import config from '#includes/config.ts';
import ImgurClient from 'imgur';
export default class modal_memes_add extends appModalBase
{
    cooldown = 3;
    parentName = 'memes';
    name = 'add';

    async buildComponents()
    {
        const modal = this.builded;
        if (!modal) {
            throw new Error('Memes add modal must be initialized before building components.');
        }

        let textLabel = new LabelBuilder()
                .setLabel(lang.translate(this.parentName, `MODAL_${this.name.toUpperCase()}_COMPONENT_LABEL_DESCRIPTION`))
                .setDescription(lang.translate(this.parentName, `MODAL_${this.name.toUpperCase()}_COMPONENT_DESCRIPTION_DESCRIPTION`))
                .setTextInputComponent(
                    new TextInputBuilder()
                        .setCustomId(`${this.name}_description`)
                        .setStyle(TextInputStyle.Paragraph)
                        .setMaxLength(255)
                        .setMinLength(2)
                );
        modal.addLabelComponents(textLabel);

        let uploadLabel = new LabelBuilder()
                .setLabel(lang.translate(this.parentName, `MODAL_${this.name.toUpperCase()}_COMPONENT_LABEL_CONTENT`))
                .setDescription(lang.translate(this.parentName, `MODAL_${this.name.toUpperCase()}_COMPONENT_DESCRIPTION_CONTENT`))
                .setFileUploadComponent(
                    new FileUploadBuilder()
                        .setCustomId(`${this.name}_content`)
                        .setMinValues(1)
                );
        modal.addLabelComponents(uploadLabel);
        return this;
    }

    async execute(interaction: ModalSubmitInteraction)
    {
        let description = interaction.fields.getTextInputValue(`${this.name}_description`);
        const uploadedFile = interaction.fields
            .getUploadedFiles(`${this.name}_content`, true)
            .first();
        if (!uploadedFile) {
            log.err('No file was uploaded for the meme.');
            return false;
        }

        const client = new ImgurClient({ clientId: config.IMGUR_CLIENT_ID });
        const response = await client.upload({
            image: uploadedFile.url,
            title: description,
            type: 'url',
            description: 'Meme uploaded via API '+config.DISCORD_BOT_NAME,
        });

        if(!response.success){
            log.err('Error uploading to imgur: '+response.status+' | '+response.data);
            return false;
        }


        let result = await model_memes.insert({
            server: interaction.guild?.id,
            description: description,
            content: response.data.link,
            created_by: interaction.user.id
        });

        if(!result){
            await interaction.reply({
                content: lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_ERROR`),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        await interaction.reply({
            content: lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_SUCCESS`),
            embeds: [
                new EmbedBuilder()
                    .setColor('Random')
                    .setImage(result.content)
                    .setFooter({
                        text: `#${result.order_id} | ${result.description}`
                    })
                    .setTimestamp(result.created_at)
            ]
        });
        return true;
    }
}