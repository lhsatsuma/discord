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
import {Colors, EmbedBuilder} from 'discord.js';
import log from '#includes/log.ts';
import redisWatchBase from '#includes/redisWatchBase.ts';

type TwitchLiveEvent = {
    message_id?: unknown;
    channel_id?: unknown;
    broadcaster_user_id?: unknown;
    broadcaster_user_name?: unknown;
    broadcaster_user_login?: unknown;
    title?: unknown;
    category_name?: unknown;
    thumbnail_url?: unknown;
    stream_id?: unknown;
    started_at?: unknown;
    notification_message?: unknown;
    mention_role_id?: unknown;
};


export default class announceTwitchLive extends redisWatchBase
{
    name: string = 'discord-bot:twitch-stream-online';

    async execute(message: string): Promise<void>
    {
        let event: TwitchLiveEvent;
        try {
            event = JSON.parse(message);
        } catch {
            log.warning('Ignored invalid Twitch live event from Redis.');
            return;
        }
        const channelId = typeof event.channel_id === 'string' ? event.channel_id : '';
        const broadcasterId = typeof event.broadcaster_user_id === 'string' ? event.broadcaster_user_id : '';
        if (!/^\d{17,20}$/.test(channelId) || !/^\d{1,20}$/.test(broadcasterId)) {
            log.warning(`Ignored Twitch live event with invalid routing data for broadcaster ${broadcasterId || 'unknown'}.`);
            return;
        }

        log.info(`Received Twitch stream.online event ${String(event.message_id ?? 'unknown')} from Redis for broadcaster ${broadcasterId} and channel ${channelId}.`);
        const channel = await this.main.channels.fetch(channelId);
        if (!channel || !channel.isTextBased() || !('send' in channel) || typeof channel.send !== 'function') {
            log.warning(`Twitch live destination channel ${channelId} is unavailable or not text based.`);
            return;
        }
        
        const name = typeof event.broadcaster_user_name === 'string' ? event.broadcaster_user_name : 'A Twitch streamer';
        const login = typeof event.broadcaster_user_login === 'string' ? event.broadcaster_user_login : '';
        const twitchUrl = `https://www.twitch.tv/${encodeURIComponent(login || broadcasterId)}`;
        const title = typeof event.title === 'string' && event.title ? event.title : `${name} is live on Twitch!`;
        const embed = new EmbedBuilder()
            .setColor(Colors.Purple)
            .setAuthor({name: `${name} is live on Twitch!`})
            .setTitle(title.slice(0, 256))
            .setURL(twitchUrl);
        if (typeof event.category_name === 'string' && event.category_name) embed.setDescription(`Playing **${event.category_name.slice(0, 200)}**`);
        if (typeof event.thumbnail_url === 'string' && event.thumbnail_url.startsWith('https://')) {
            const thumbnail = event.thumbnail_url.replace('{width}', '1280').replace('{height}', '720');
            embed.setImage(thumbnail);
        }
        if (typeof event.started_at === 'string' && event.started_at) embed.setTimestamp(new Date(event.started_at));
        const roleId = typeof event.mention_role_id === 'string' && /^\d{17,20}$/.test(event.mention_role_id)
            ? event.mention_role_id
            : '';
        const roleMention = roleId ? `<@&${roleId}>` : '';
        const configuredMessage = typeof event.notification_message === 'string'
            ? event.notification_message
                .replaceAll('{broadcaster}', name)
                .replaceAll('{url}', twitchUrl)
                .trim()
            : '';
        const content = [roleMention, configuredMessage || `${name} is live on Twitch! ${twitchUrl}`]
            .filter(Boolean)
            .join('\n')
            .slice(0, 2000);
        await channel.send({content, embeds: [embed], allowedMentions: {parse: [], roles: roleId ? [roleId] : []}});
        log.info(`Announced Twitch stream for broadcaster ${broadcasterId} in channel ${channelId}.`);
    }
}
