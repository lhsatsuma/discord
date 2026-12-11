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
 * SOFTWARE.
 */

import {SlashCommandSubcommandBuilder, type ChatInputCommandInteraction} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import log from '#includes/log.ts';
import model_servers from '#models/server.ts';
import {musicPlayback} from '#includes/music.ts';

export default class music_queue extends appSubCommandBase
{
    deferEphemeral = true;
    parentName = 'music';
    name = 'queue';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_QUEUE_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_QUEUE_DESCRIPTION'));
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
            const queue = await musicPlayback.listQueue(guildId);
            if (!queue?.songs.length) {
                await interaction.editReply(lang.translate(this.parentName, 'QUEUE_EMPTY'));
                return true;
            }
            const pagination = this.buildPagination(interaction, {limit: 10});
            pagination.setTitle(lang.translate(this.parentName, 'QUEUE_TITLE'));
            pagination.setDescriptions(queue.songs.map(song => {
                const requester = /^\d{17,20}$/.test(song.created_by)
                    ? `<@${song.created_by}>`
                    : lang.translate(this.parentName, 'QUEUE_UNKNOWN_REQUESTER');
                return `**${song.queue_number}.** [${song.title}](${song.source_url}) (${Math.floor(song.duration_seconds / 60)}:${String(song.duration_seconds % 60).padStart(2, '0')}) (${requester})`;
            }));
            pagination.render();
        } catch (error) {
            log.warning(`Could not display the music queue in server ${guildId}: ${error}`);
            await interaction.editReply(lang.translate('globals', 'DB_ERROR'));
        }
        return true;
    }
}
