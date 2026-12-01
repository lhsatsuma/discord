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

import { MessageFlags, SlashCommandSubcommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import lang from '#includes/lang.ts';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import model_server_members from '#models/server_members.ts';

export default class birthday_remove extends appSubCommandBase
{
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
