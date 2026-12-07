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

import { SlashCommandSubcommandBuilder, ChatInputCommandInteraction, MessageFlags} from 'discord.js';
import lang from '#includes/lang.ts';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import model_server_members from '#models/server_members.ts';
export default class birthday_add extends appSubCommandBase
{
    deferEphemeral = true;
    cooldown = 3;
    parentName = 'birthday';
    name = 'add';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
        .setName(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_NAME`))
        .setDescription(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_DESCRIPTION`))
            .addUserOption(option =>
                option
                    .setName('user')
                    .setDescription(lang.translate('birthday', `SUBCMD_${this.name.toUpperCase()}_OPTION_USER`))
                    .setRequired(true)
            )
        .addStringOption(option =>
                option.setName('birthdate')
                    .setDescription(lang.translate('birthday', `SUBCMD_${this.name.toUpperCase()}_OPTION_BIRTHDATE`))
                    .setRequired(true)
                    .setMinLength(5)
                    .setMaxLength(5)
            );
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const user = interaction.options.getUser('user');
        const birthdate = interaction.options.getString('birthdate');

        const birthdayUser = user ?? interaction.user;
        if (birthdayUser.id !== interaction.user.id && !await this.requireManageGuild(interaction)) {
            return true;
        }

        if (!birthdate) {
            return false;
        }

        const birthdateParts = /^(\d{2})\/(\d{2})$/.exec(birthdate);
        const isUsLocale = lang.locale?.startsWith('en');
        const firstPart = birthdateParts ? Number(birthdateParts[1]) : 0;
        const secondPart = birthdateParts ? Number(birthdateParts[2]) : 0;
        const month = isUsLocale ? firstPart : secondPart;
        const day = isUsLocale ? secondPart : firstPart;
        const daysInMonth = month >= 1 && month <= 12
            ? new Date(Date.UTC(2000, month, 0)).getUTCDate()
            : 0;

        if (!birthdateParts || day < 1 || day > daysInMonth) {
            await interaction.reply({
                content: lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_FORMAT_ERROR`),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        let birthdayClass = new model_server_members();
        
        const activeBirthday = await birthdayClass.selectActive({server: interaction.guild?.id, user_id: birthdayUser.id});
        if(activeBirthday === false){
            await interaction.reply({
                content: lang.translate('globals', 'DB_ERROR'),
                flags: [MessageFlags.Ephemeral]
            });
            return false;
        }

        const birthdateFull = new Date(Date.UTC(2000, month - 1, day)).toUTCString();
        birthdayClass.birthdate = birthdateFull;
        birthdayClass.server = interaction.guild?.id;
        birthdayClass.user_id = birthdayUser.id;
        birthdayClass.username = birthdayUser.username;
        birthdayClass.created_by = interaction.user.id;
        
        if(!await birthdayClass.save()){
            await interaction.reply({
                content: lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_FORMAT_ERROR`),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }


        await interaction.reply({
            content: lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_SUCCESS`),
            flags: [MessageFlags.Ephemeral]
        });
        return true;
    }
}
