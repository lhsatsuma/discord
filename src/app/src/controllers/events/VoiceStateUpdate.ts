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

import { Colors, EmbedBuilder, Events, type GuildMember, type VoiceState } from 'discord.js';
import entryPointApp from '#src/entryPointApp.ts';
import lang from '#includes/lang.ts';
import log from '#includes/log.ts';
import model_servers from '#models/server.ts';

export default class VoiceStateUpdate
{
    main: entryPointApp;

    constructor(main: entryPointApp)
    {
        this.main = main;
    }

    init()
    {
        this.main.on(Events.VoiceStateUpdate, async (oldState, newState) => {
            if (oldState.channelId === newState.channelId) {
                return;
            }

            const member = newState.member ?? oldState.member;
            if (!member) {
                log.warning('Voice state update did not include a guild member.');
                return;
            }

            const channelId = newState.channelId ?? oldState.channelId;
            if (!channelId) {
                return;
            }

            log.debug(`[${newState.guild?.name}#${newState.channelId}@${member.nickname}] [VoiceStateUpdate] trigger`);

            const settings = await new model_servers().getServerSettings(newState.guild.id);
            if (settings === false) {
                log.warning(`Could not load voice update setting for guild ${newState.guild.id}.`);
                return;
            }
            if (!settings.send_voice_update) {
                return;
            }

            await lang.runWithLocale(
                settings.locale,
                () => this.sendVoiceUpdate(newState, member, channelId, settings.admin_channels)
            );
        });
    }

    private async sendVoiceUpdate(
        state: VoiceState,
        member: GuildMember,
        channelId: string,
        adminChannels: string[]
    ): Promise<void>
    {
        const translationKey = state.channelId
            ? 'VOICE_STATE_CONNECTED'
            : 'VOICE_STATE_DISCONNECTED';
        const embed = new EmbedBuilder()
            .setColor(Colors.Blue)
            .setTitle(state.guild.name)
            .setDescription(lang.translate('globals', translationKey, [member.id, channelId]))
            .setTimestamp();

        for (const adminChannelId of adminChannels) {
            try {
                const channel = await state.guild.channels.fetch(adminChannelId);
                if (!channel?.isSendable()) {
                    log.warning(`Admin channel ${adminChannelId} is unavailable or not sendable.`);
                    continue;
                }

                await channel.send({embeds: [embed]});
            } catch (error) {
                log.warning(`Could not send voice state update to admin channel ${adminChannelId}: ${error}`);
            }
        }
    }
}
