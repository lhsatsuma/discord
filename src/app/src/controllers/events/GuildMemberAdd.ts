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

import { ChannelType, Events, type GuildMember } from 'discord.js';
import entryPointApp from '#src/entryPointApp.ts';
import log from '#includes/log.ts';
import model_servers from '#models/server.ts';

export default class GuildMemberAdd
{
    main: entryPointApp;

    constructor(main: entryPointApp)
    {
        this.main = main;
    }

    init()
    {
        this.main.on(Events.GuildMemberAdd, async (member) => {
            try {
                log.debug(`[${member.guild.id}][${member.id}] New member entered!`);
                await this.sendWelcomeMessage(member);
            } catch (error) {
                log.warning(`Could not send welcome message for member ${member.id} in guild ${member.guild.id}: ${error}`);
            }
        });
    }

    private async sendWelcomeMessage(member: GuildMember): Promise<void>
    {
        const settings = await new model_servers().getServerSettings(member.guild.id);
        if (settings === false) {
            log.warning(`Could not load welcome message settings for guild ${member.guild.id}.`);
            return;
        }
        if (!settings.welcome_message_active) {
            return;
        }
        if (!settings.welcome_channel_id || !settings.welcome_message) {
            log.warning(`Welcome messages are active but incomplete for guild ${member.guild.id}.`);
            return;
        }

        let channel;
        try {
            channel = await member.guild.channels.fetch(settings.welcome_channel_id);
        } catch (error) {
            log.warning(`Could not fetch welcome channel ${settings.welcome_channel_id} in guild ${member.guild.id}: ${error}`);
            return;
        }

        if (!channel || channel.type !== ChannelType.GuildText || !channel.isSendable()) {
            log.warning(`Welcome channel ${settings.welcome_channel_id} is unavailable or not a text channel.`);
            return;
        }

        const content = settings.welcome_message.replaceAll('[@user]', `<@${member.id}>`);
        if (content.length > 2000) {
            log.warning(`Welcome message for guild ${member.guild.id} exceeds Discord's message length limit.`);
            return;
        }

        await channel.send({
            content,
            allowedMentions: {
                parse: [],
                users: [member.id]
            }
        });
    }
}