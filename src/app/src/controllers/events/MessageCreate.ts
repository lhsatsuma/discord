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

import {
    Colors,
    EmbedBuilder,
    Events,
    PermissionFlagsBits,
    type Guild,
    type GuildBasedChannel,
    type GuildTextBasedChannel,
    type Message
} from 'discord.js';
import entryPointApp from '#src/entryPointApp.ts';
import lang from '#includes/lang.ts';
import log from '#includes/log.ts';
import model_servers, {type autobanPunishment, type serverSettings} from '#models/server.ts';

type MessageDeletionSweep = {
    deletedMessages: number;
    scannedChannels: number;
    failedChannels: number;
};

export default class MessageCreate
{
    main: entryPointApp;
    private readonly activeAutoban = new Set<string>();

    constructor(main: entryPointApp)
    {
        this.main = main;
    }

    init()
    {
        this.main.on(Events.MessageCreate, async (message) => {
            try {
                await this.handleMessage(message);
            } catch (error) {
                log.warning(`Could not process autoban for message ${message.id}: ${error}`);
            }
        });
    }

    private async handleMessage(message: Message): Promise<void>
    {
        if (!message.guild || message.author.bot || message.webhookId) {
            return;
        }
        const guild = message.guild;

        log.debug(`[${message.guild?.name}#${message.channelId}@${message.author.username}] Sended message`);

        const settings = await new model_servers().getServerSettings(guild.id);
        if (settings === false) {
            log.warning(`Could not load autoban configuration for guild ${guild.id}.`);
            return;
        }
        if (!settings.forbidden_channels.includes(message.channelId)) {
            return;
        }

        await lang.runWithLocale(
            settings.locale,
            () => this.handleForbiddenMessage(message, guild, settings)
        );
    }

    private async handleForbiddenMessage(
        message: Message,
        guild: Guild,
        settings: serverSettings
    ): Promise<void>
    {
        let member = message.member;
        if (!member) {
            try {
                member = await guild.members.fetch(message.author.id);
            } catch (error) {
                log.warning(`Could not fetch member ${message.author.id} for autoban: ${error}`);
                return;
            }
        }

        if (member.permissions.has(PermissionFlagsBits.Administrator)
            || member.permissions.has(PermissionFlagsBits.ManageMessages)
            || member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
            return;
        }

        const lockKey = `${guild.id}:${member.id}`;
        if (this.activeAutoban.has(lockKey)) return;
        if (settings.autoban_punishment === 'ban' && !member.bannable) {
            log.warning(`Cannot ban member ${member.id} for autoban: member is not bannable.`);
            return;
        }
        if (settings.autoban_punishment === 'mute' && !member.moderatable) {
            log.warning(`Cannot timeout member ${member.id} for autoban: member is not moderatable.`);
            return;
        }
        this.activeAutoban.add(lockKey);

        let punishmentApplied = false;
        const punishmentReason = `Message sent in autoban channel ${message.channelId} (${message.id}).`;
        try {
            if (settings.autoban_punishment === 'ban') {
                const deleteMessageSeconds = Math.min(
                    7 * 24 * 60 * 60,
                    Math.max(0, settings.autoban_del_period * 60)
                );
                await guild.members.ban(member, {reason: punishmentReason, deleteMessageSeconds});
            } else {
                await member.timeout(
                    settings.autoban_mute_days * 24 * 60 * 60 * 1000,
                    punishmentReason
                );
            }
            punishmentApplied = true;
        } catch (error) {
            log.warning(
                `Could not ${settings.autoban_punishment} member ${member.id} `
                + `for using forbidden channel ${message.channelId}: ${error}`
            );
        }

        try {
            if (!punishmentApplied) {
                await this.sendAdminLog(message, settings.admin_channels, settings.autoban_punishment, false, null);
                return;
            }

            if (settings.autoban_del_period === 0) {
                await message.delete().catch((error: unknown) => {
                    log.warning(`Could not delete autoban trigger message ${message.id}: ${error}`);
                });
            }

            if (settings.autoban_punishment === 'ban') {
                await this.sendAdminLog(message, settings.admin_channels, settings.autoban_punishment, true, null);
                return;
            }

            await this.runMessageDeletionSweep(
                message,
                guild,
                member.id,
                settings.admin_channels,
                settings.autoban_del_period,
                settings.autoban_punishment,
                true
            );
        } catch (error) {
            log.warning(`Could not complete autoban cleanup workflow for message ${message.id}: ${error}`);
        } finally {
            this.activeAutoban.delete(lockKey);
        }
    }

    private async runMessageDeletionSweep(
        message: Message,
        guild: Guild,
        memberId: string,
        adminChannels: string[],
        periodMinutes: number,
        punishment: autobanPunishment,
        punishmentApplied: boolean
    ): Promise<void>
    {
        await this.sendAdminLog(message, adminChannels, punishment, punishmentApplied, null);

        if (!punishmentApplied) return;

        try {
            const result = await this.deleteMemberMessages(guild, memberId, periodMinutes);
            log.info(
                `Autoban message sweep for member ${memberId} in guild ${message.guildId}: `
                + `${result.deletedMessages} message(s) deleted across ${result.scannedChannels} channel(s), `
                + `${result.failedChannels} channel(s) failed.`
            );
            await this.sendAdminLog(message, adminChannels, punishment, punishmentApplied, result);
        } catch (error) {
            log.warning(`Autoban message sweep failed for member ${memberId} in guild ${message.guildId}: ${error}`);
            await this.sendAdminLog(message, adminChannels, punishment, punishmentApplied, {
                deletedMessages: 0,
                scannedChannels: 0,
                failedChannels: 1
            });
        }
    }

    private async deleteMemberMessages(
        guild: Guild,
        memberId: string,
        periodMinutes: number
    ): Promise<MessageDeletionSweep>
    {
        const cutoffTimestamp = Date.now() - periodMinutes * 60_000;
        const guildChannels = await guild.channels.fetch();
        const channels = new Map<string, GuildTextBasedChannel>();
        let failedChannels = 0;

        for (const channel of guildChannels.values()) {
            if (!channel || !this.isGuildTextBasedChannel(channel)) {
                continue;
            }

            channels.set(channel.id, channel);
            if (!('threads' in channel)) {
                continue;
            }

            try {
                const activeThreads = await channel.threads.fetchActive();
                for (const thread of activeThreads.threads.values()) {
                    channels.set(thread.id, thread);
                }

                for (const type of ['public', 'private'] as const) {
                    let before: Date | undefined;
                    while (true) {
                        const archivedThreads = await channel.threads.fetchArchived({
                            type,
                            limit: 100,
                            ...(before ? {before} : {})
                        });
                        if (!archivedThreads.threads.size) {
                            break;
                        }

                        let oldestArchiveTimestamp = Number.POSITIVE_INFINITY;
                        for (const thread of archivedThreads.threads.values()) {
                            const archiveTimestamp = thread.archiveTimestamp ?? 0;
                            oldestArchiveTimestamp = Math.min(oldestArchiveTimestamp, archiveTimestamp);
                            if (archiveTimestamp >= cutoffTimestamp) {
                                channels.set(thread.id, thread);
                            }
                        }

                        if (!archivedThreads.hasMore || oldestArchiveTimestamp < cutoffTimestamp) {
                            break;
                        }
                        before = new Date(oldestArchiveTimestamp);
                    }
                }
            } catch (error) {
                failedChannels++;
                log.warning(`Could not enumerate threads in channel ${channel.id} during autoban cleanup: ${error}`);
            }
        }

        let deletedMessages = 0;
        let scannedChannels = 0;

        for (const channel of channels.values()) {
            scannedChannels++;
            try {
                deletedMessages += await this.deleteMemberMessagesFromChannel(
                    channel,
                    memberId,
                    cutoffTimestamp
                );
            } catch (error) {
                failedChannels++;
                log.warning(`Could not scan messages in channel ${channel.id} for autoban cleanup: ${error}`);
            }
        }

        return {deletedMessages, scannedChannels, failedChannels};
    }

    private async deleteMemberMessagesFromChannel(
        channel: GuildTextBasedChannel,
        memberId: string,
        cutoffTimestamp: number
    ): Promise<number>
    {
        let deletedMessages = 0;
        let before: string | undefined;

        while (true) {
            const messages = await channel.messages.fetch({
                limit: 100,
                ...(before ? {before} : {})
            });
            if (!messages.size) {
                break;
            }

            const userMessages = messages.filter((message) =>
                message.author.id === memberId && message.createdTimestamp >= cutoffTimestamp
            );
            if (userMessages.size === 1) {
                const message = userMessages.first();
                if (message) {
                    await message.delete();
                    deletedMessages++;
                }
            } else if (userMessages.size > 1) {
                const deleted = await channel.bulkDelete(userMessages);
                deletedMessages += deleted.size;
            }

            const oldestMessage = messages.last();
            if (!oldestMessage || oldestMessage.createdTimestamp <= cutoffTimestamp || messages.size < 100) {
                break;
            }
            before = oldestMessage.id;
        }

        return deletedMessages;
    }

    private isGuildTextBasedChannel(channel: GuildBasedChannel): channel is GuildTextBasedChannel
    {
        return channel.isTextBased() && 'bulkDelete' in channel;
    }

    private async sendAdminLog(
        message: Message,
        adminChannels: string[],
        punishment: autobanPunishment,
        punishmentApplied: boolean,
        sweep: MessageDeletionSweep | null
    ): Promise<void>
    {
        if (!message.guild) {
            return;
        }

        const embed = new EmbedBuilder()
            .setColor(punishmentApplied ? Colors.Red : Colors.Orange)
            .setTitle(lang.translate('autoban', 'LOG_TITLE'))
            .setDescription(lang.translate('autoban', 'LOG_DESCRIPTION', [message.author.id, message.channelId]))
            .addFields(
                {
                    name: lang.translate('autoban', 'LOG_MEMBER'),
                    value: `<@${message.author.id}> (\`${message.author.id}\`)`,
                    inline: true
                },
                {
                    name: lang.translate('autoban', 'LOG_CHANNEL'),
                    value: `<#${message.channelId}>`,
                    inline: true
                },
                {
                    name: lang.translate('autoban', 'LOG_MESSAGE'),
                    value: (message.content || lang.translate('autoban', 'LOG_EMPTY_MESSAGE')).slice(0, 1024),
                    inline: false
                },
                {
                    name: lang.translate('autoban', 'LOG_ACTIONS'),
                    value: lang.translate('autoban', 'LOG_ACTIONS_RESULT', [
                        lang.translate('autoban', `ACTION_${punishment.toUpperCase()}`),
                        lang.translate('globals', punishmentApplied ? 'YES' : 'NO'),
                        sweep
                            ? lang.translate('autoban', 'LOG_SWEEP_RESULT', [
                                sweep.deletedMessages,
                                sweep.scannedChannels,
                                sweep.failedChannels
                            ])
                            : lang.translate('autoban', 'LOG_SWEEP_STARTED')
                    ]),
                    inline: false
                }
            )
            .setTimestamp(message.createdAt);

        for (const adminChannelId of adminChannels) {
            try {
                const channel = await message.guild.channels.fetch(adminChannelId);
                if (!channel?.isSendable()) {
                    log.warning(`Admin channel ${adminChannelId} is unavailable or not sendable for autoban logs.`);
                    continue;
                }

                await channel.send({
                    embeds: [embed],
                    allowedMentions: {parse: []}
                });
            } catch (error) {
                log.warning(`Could not send autoban log to admin channel ${adminChannelId}: ${error}`);
            }
        }
    }
}
