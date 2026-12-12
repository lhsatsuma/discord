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

import {ChannelType, SlashCommandSubcommandBuilder, type ChatInputCommandInteraction} from 'discord.js';
import type {VoiceBasedChannel} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import log from '#includes/log.ts';
import model_servers from '#models/server.ts';
import {musicPlayback} from '#includes/music.ts';

export default class music_join extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'music';
    name = 'join';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_JOIN_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_JOIN_DESCRIPTION'))
            .addChannelOption(option => option
                .setName(lang.translate(this.parentName, 'SUBCMD_JOIN_OPTION_CHANNEL_NAME'))
                .setDescription(lang.translate(this.parentName, 'SUBCMD_JOIN_OPTION_CHANNEL_DESCRIPTION'))
                .addChannelTypes(ChannelType.GuildVoice)
                .setRequired(false));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const guild = interaction.guild;
        if (!guild) {
            await interaction.editReply(lang.translate(this.parentName, 'MUSIC_SERVER_ONLY'));
            return true;
        }
        if (musicPlayback.hasSession(guild.id)) {
            await interaction.editReply(lang.translate(this.parentName, 'JOIN_ALREADY_CONNECTED'));
            return true;
        }

        const settings = await new model_servers().getServerSettings(guild.id);
        if (settings === false) {
            await interaction.editReply(lang.translate('globals', 'DB_ERROR'));
            return true;
        }
        if (!settings.music_enabled) {
            await interaction.editReply(lang.translate(this.parentName, 'MUSIC_DISABLED'));
            return true;
        }

        let channel = interaction.options.getChannel(
            lang.translate(this.parentName, 'SUBCMD_JOIN_OPTION_CHANNEL_NAME'),
            false
        ) as VoiceBasedChannel | null;
        if (!channel) {
            try {
                const member = await guild.members.fetch(interaction.user.id);
                channel = member.voice.channel;
            } catch (error) {
                log.warning(`Could not find voice state for ${interaction.user.id} in server ${guild.id}: ${error}`);
            }
        }
        if (!channel) {
            await interaction.editReply(lang.translate(this.parentName, 'JOIN_NO_VOICE_CHANNEL'));
            return true;
        }

        try {
            const joined = await musicPlayback.join(guild, channel);
            await interaction.editReply(lang.translate(this.parentName, joined ? 'JOIN_CONNECTED' : 'JOIN_ALREADY_CONNECTED', [channel.name]));
        } catch (error) {
            log.warning(`Could not join voice channel ${channel.id} in server ${guild.id}: ${error}`);
            await interaction.editReply(lang.translate(this.parentName, 'JOIN_FAILED'));
        }
        return true;
    }
}
