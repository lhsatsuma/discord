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

import lang from '#includes/lang.ts';
import { SlashCommandBuilder, PermissionFlagsBits, MessageFlags, ChatInputCommandInteraction } from "discord.js";
import appCommandBase from "#includes/commands/appCommandBase.ts";
import utils from '#includes/utils.ts';

export default class pinguser extends appCommandBase
{
    name = 'pinguser';
    cooldown = 30;
    deferEphemeral = true;
    async build()
    {
        this.builded = new SlashCommandBuilder();
        this.builded
		.setName(lang.translate(this.name, `CMD_${this.name.toUpperCase()}_NAME`))
		.setDescription(lang.translate(this.name, `CMD_${this.name.toUpperCase()}_DESCRIPTION`))
		.addUserOption(option =>
			option
				.setName('target')
				.setDescription(lang.translate(this.name, `CMD_${this.name.toUpperCase()}_OPTION_TARGET`))
				.setRequired(true))
		.addIntegerOption(option =>
			option
				.setName('times')
				.setDescription(lang.translate(this.name, `CMD_${this.name.toUpperCase()}_OPTION_TIMES`))
				.setRequired(true)
				.setMinValue(1)
				.setMaxValue(10))
		.setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        return super.build();
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const target = interaction.options.getUser('target');
		const times = interaction.options.getInteger('times') ?? 0;
		await interaction.reply({
			content: lang.translate(this.name, `CMD_${this.name.toUpperCase()}_SUCCESS`),
			flags: [MessageFlags.Ephemeral],
		});

		const channel = interaction.channel;
        if (!channel?.isSendable()) {
            return false;
        }
		
		let messageSended = null;
		for(let i=0;i<times;i++){
		 	messageSended = await channel.send(lang.translate(this.name, `CMD_${this.name.toUpperCase()}_SUCCESS_USER`, [target?.id]));
			await utils.sleep(1500);
			if(i<times-1) {
				await messageSended.delete();
			}
		}
		return true;
    }
}
