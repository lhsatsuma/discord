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

import { MessageFlags, SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import lang from '#includes/lang.ts';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import model_server_members from '#models/server_members.ts';

export default class birthday_remove extends appSubCommandBase
{
    deferEphemeral = true;
    cooldown = 3;
    parentName = 'birthday';
    name = 'remove';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_NAME`))
            .setDescription(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_DESCRIPTION`))
            .addUserOption((option) =>
                option
                    .setName('user')
                    .setDescription(lang.translate(this.parentName, `SUBCMD_${this.name.toUpperCase()}_OPTION_USER`))
            );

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

        const selectedUser = interaction.options.getUser('user');
        if (selectedUser && selectedUser.id !== interaction.user.id && !await this.requireManageGuild(interaction)) {
            return true;
        }
        const userId = selectedUser?.id ?? interaction.user.id;
        const birthday = new model_server_members();
        const registeredBirthday = await birthday.selectActive({
            server: serverId,
            user_id: userId
        });

        if (registeredBirthday === false) {
            await interaction.reply({
                content: lang.translate('globals', 'DB_ERROR'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        if (!registeredBirthday?.birthdate) {
            await interaction.reply({
                content: lang.translate(this.parentName, 'SUBCMD_REMOVE_NOT_FOUND', [userId]),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        birthday.birthdate = null;
        if (!await birthday.save()) {
            await interaction.reply({
                content: lang.translate(this.parentName, 'SUBCMD_REMOVE_ERROR'),
                flags: [MessageFlags.Ephemeral]
            });
            return true;
        }

        await interaction.reply({
            content: lang.translate(this.parentName, 'SUBCMD_REMOVE_SUCCESS', [userId]),
            flags: [MessageFlags.Ephemeral]
        });
        return true;
    }
}
