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

import {SlashCommandSubcommandBuilder, type ChatInputCommandInteraction} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import log from '#includes/log.ts';
import model_servers from '#models/server.ts';
import {musicPlayback} from '#includes/music.ts';

export default class music_skip extends appSubCommandBase
{
    deferEphemeral = false;
    parentName = 'music';
    name = 'skip';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_SKIP_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_SKIP_DESCRIPTION'));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        const guildId = interaction.guildId;
        if (!guildId) {
            await interaction.editReply(lang.translate(this.parentName, 'MUSIC_SERVER_ONLY'));
            return true;
        }
        const settings = await new model_servers().getServerSettings(guildId);
        if (settings === false) {
            await interaction.editReply(lang.translate('globals', 'DB_ERROR'));
            return true;
        }
        if (!settings.music_enabled) {
            await interaction.editReply(lang.translate(this.parentName, 'MUSIC_DISABLED'));
            return true;
        }
        try {
            const skippedSong = await musicPlayback.skip(guildId);
            const message = skippedSong
                ? lang.translate(this.parentName, 'SKIP_DONE', [skippedSong.title, interaction.user.id])
                : lang.translate(this.parentName, 'SKIP_NOT_PLAYING');
            await interaction.editReply({
                content: message,
                allowedMentions: {parse: []},
            });
        } catch (error) {
            log.warning(`Could not skip the current song in server ${guildId}: ${error}`);
            await interaction.editReply(lang.translate('globals', 'DB_ERROR'));
        }
        return true;
    }
}
