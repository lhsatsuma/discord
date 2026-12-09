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

import model_base from '#models/base.ts';
import type {saveOptions} from '#models/base.ts';
import { DEFAULT_LOCALE, isLocaleCode, type LocaleCode } from '#includes/lang.ts';
import redisCache from '#includes/cache/redis_cache.ts';
import log from '#includes/log.ts';
import config from '#includes/config.ts';
import model_admin_channels from '#models/admin_channels.ts';
import model_birthday_channels from '#models/birthday_channels.ts';
import model_channels_forbidden from '#models/channels_forbidden.ts';
import model_server_config, {type serverConfigRecord} from '#models/server_config.ts';
import { fieldTypeInterface } from '#interfaces/fieldInterface.ts';
import type { fieldInterface } from '#interfaces/fieldInterface.ts';

const SERVER_SETTINGS_CACHE_TTL_SECONDS = 600;
const SERVER_SETTING_CONFIG_CODES = [
    'reddit_odd_memes',
    'subreddits_memes',
    'autoban_del_period',
    'autoban_punishment',
    'autoban_mute_days',
    'send_voice_update',
    'welcome_message_active',
    'welcome_channel_id',
    'welcome_message',
    'locale',
    'trivia_categories',
    'court_channel_id',
    'court_vote_hours',
    'music_enabled',
    'music_sources',
] as const;
const SERVER_SETTINGS_CACHE_KEY_PREFIX =
    `dbike-bot-srv-cfg:`;

const serverSettingsCacheKey = (serverId: string): string =>
    `${SERVER_SETTINGS_CACHE_KEY_PREFIX}${serverId}`;

export const DEFAULT_AUTOBAN_DELETE_PERIOD_MINUTES = 60;
export const DEFAULT_AUTOBAN_MUTE_DAYS = 7;

export type autobanPunishment = 'ban' | 'mute';

export interface serverSettings
{
    locale: LocaleCode;
    reddit_odd_memes: number;
    subreddits_memes: string[];
    autoban_del_period: number;
    autoban_punishment: autobanPunishment;
    autoban_mute_days: number;
    send_voice_update: boolean;
    welcome_message_active: boolean;
    welcome_channel_id: string | null;
    welcome_message: string;
    admin_channels: string[];
    birthday_channels: string[];
    forbidden_channels: string[];
    trivia_categories: string[];
    court_channel_id: string | null;
    court_vote_hours: number;
    music_enabled: boolean;
    music_sources: ('youtube' | 'soundcloud')[];
}

const serverFields = {
    id: {
        label: 'ID',
        type: fieldTypeInterface.string,
        minLength: 1,
        maxLength: 255,
        pk: true
    },
    created_at: {
        label: 'Created At',
        type: fieldTypeInterface.datetime,
    },
    updated_at: {
        label: 'Updated At',
        type: fieldTypeInterface.datetime,
    },
    created_by: {
        label: 'Created By',
        type: fieldTypeInterface.string,
        minLength: 1,
        maxLength: 255,
    },
    active: {
        label: 'Active',
        type: fieldTypeInterface.boolean,
    },
    name: {
        label: 'Name',
        type: fieldTypeInterface.string,
        maxLength: 255,
    },
} as const satisfies Record<string, fieldInterface>;

export default class model_servers extends model_base
{
    table = 'servers';
    fields = serverFields;
    id?: string;
    created_at?: Date | string;
    updated_at?: Date | string;
    created_by?: string;
    active?: boolean;
    name?: string;

    async syncJoinedGuilds(guilds: Array<{id: string; name: string}>): Promise<boolean>
    {
        try {
            if (!await this.beginTransaction()) return false;
            const joinedIds = new Set(guilds.map(guild => guild.id));
            const existingWhere = joinedIds.size
                ? `active = true OR id = ANY(${this.bind([...joinedIds])}::text[])`
                : 'active = true';
            const existingResult = await this.select('id, name, active', [], existingWhere);
            const existingServers = new Map((existingResult.rows as Array<{id: string; name: string; active: boolean}>)
                .map(server => [server.id, server]));

            for (const server of existingServers.values()) {
                if (server.active && !joinedIds.has(server.id)) {
                    const saved = await this.save({id: server.id, active: false});
                    if (!saved) throw new Error(`Could not deactivate server ${server.id}.`);
                }
            }

            for (const guild of guilds) {
                const existing = existingServers.get(guild.id);
                if (existing && existing.name === guild.name && existing.active) continue;
                const saved = existing
                    ? await this.save({id: guild.id, name: guild.name, active: true})
                    : await this.save({id: guild.id, name: guild.name, active: true}, {forceInsert: true});
                if (!saved) throw new Error(`Could not synchronize server ${guild.id}.`);
            }
            return await this.commit();
        } catch (error) {
            await this.rollBack().catch(() => false);
            log.warning(`Could not synchronize bot guild membership: ${error}`);
            return false;
        }
    }

    async setServerActive(serverId: string, active: boolean): Promise<boolean>
    {
        try {
            const selected = await this.select(
                'id',
                [],
                `id = ${this.bind(serverId)}`,
                '',
                1
            );
            const server = selected.rows[0] as {id: string} | undefined;
            if (!server || !await this.save({id: server.id, active})) return false;
            await this.invalidateSettingsCache(serverId);
            return true;
        } catch (error) {
            log.warning(`Could not update server ${serverId} active state: ${error}`);
            return false;
        }
    }

    async selectActive(fields: { id: string }): Promise<this | null | false>
    {
        this.resetFields();
        try{
            const res = await this.select(
                Object.keys(this.fields).join(', '),
                [],
                `id = ${this.bind(fields.id)}`,
                '',
                1
            );
            const record = res.rows[0];
            if(!record){
                return null;
            }

            Object.assign(this, record);

            return this;
        }catch(e){
            return false;
        }
    }

    async getServerSettings(serverId: string): Promise<serverSettings | false>
    {
        return redisCache.getOrSet(
            serverSettingsCacheKey(serverId),
            SERVER_SETTINGS_CACHE_TTL_SECONDS,
            async () => {
                try {
                    const [adminChannels, birthdayChannels, forbiddenChannels, serverConfigRows] = await Promise.all([
                        new model_admin_channels().listByServer({server: serverId}),
                        new model_birthday_channels().listByServer({server: serverId}),
                        new model_channels_forbidden().listByServer({server: serverId}),
                        new model_server_config().listByServer(serverId, SERVER_SETTING_CONFIG_CODES),
                    ]);
                    if (
                        adminChannels === false
                        || birthdayChannels === false
                        || forbiddenChannels === false
                        || serverConfigRows === false
                    ) {
                        return false;
                    }

                    const serverConfigs = new Map<string, serverConfigRecord>(
                        serverConfigRows.map(row => [row.config_code, row])
                    );
                    const configValue = (code: string): string | null => {
                        const setting = serverConfigs.get(code);
                        return setting?.long_value ?? setting?.value ?? null;
                    };
                    const configuredLocale = configValue('locale');
                    let triviaCategories: string[] = [];
                    try {
                        const parsedCategories: unknown = JSON.parse(configValue('trivia_categories') ?? '[]');
                        if (Array.isArray(parsedCategories)) {
                            triviaCategories = [...new Set(parsedCategories.filter(
                                (category): category is string =>
                                    typeof category === 'string'
                                    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(category)
                            ))];
                        }
                    } catch {
                        log.warning(`Invalid trivia category configuration for server ${serverId}.`);
                    }
                    const redditOdds = Number(configValue('reddit_odd_memes') ?? 5);
                    const deletePeriodMinutes = Number(
                        configValue('autoban_del_period') ?? DEFAULT_AUTOBAN_DELETE_PERIOD_MINUTES
                    );
                    const muteDays = Number(configValue('autoban_mute_days') ?? DEFAULT_AUTOBAN_MUTE_DAYS);
                    const isEnabled = (value: string | null): boolean =>
                        value === 'true' || value === '1';
                    return {
                        locale: isLocaleCode(configuredLocale) ? configuredLocale : DEFAULT_LOCALE,
                        reddit_odd_memes: Number.isFinite(redditOdds) ? redditOdds : 5,
                        subreddits_memes: (configValue('subreddits_memes') ?? '')
                            .split(/[,\r\n]/)
                            .map((subreddit) => subreddit.trim())
                            .filter(Boolean),
                        autoban_del_period: Number.isFinite(deletePeriodMinutes)
                            ? deletePeriodMinutes
                            : DEFAULT_AUTOBAN_DELETE_PERIOD_MINUTES,
                        autoban_punishment: configValue('autoban_punishment') === 'mute' ? 'mute' : 'ban',
                        autoban_mute_days: Number.isFinite(muteDays)
                            ? muteDays
                            : DEFAULT_AUTOBAN_MUTE_DAYS,
                        send_voice_update: isEnabled(configValue('send_voice_update')),
                        welcome_message_active: isEnabled(configValue('welcome_message_active')),
                        welcome_channel_id: configValue('welcome_channel_id'),
                        welcome_message: configValue('welcome_message') ?? '',
                        trivia_categories: triviaCategories,
                        court_channel_id: configValue('court_channel_id'),
                        court_vote_hours: Number.isInteger(Number(configValue('court_vote_hours')))
                            && Number(configValue('court_vote_hours')) >= 1
                            && Number(configValue('court_vote_hours')) <= 168
                            ? Number(configValue('court_vote_hours'))
                            : 24,
                        music_enabled: configValue('music_enabled') === null
                            ? true
                            : isEnabled(configValue('music_enabled')),
                        music_sources: (() => {
                            try {
                                const parsedSources: unknown = JSON.parse(configValue('music_sources') ?? '["youtube","soundcloud"]');
                                if (Array.isArray(parsedSources)) {
                                    const sources = [...new Set(parsedSources.filter(
                                        (source): source is 'youtube' | 'soundcloud' =>
                                            source === 'youtube' || source === 'soundcloud'
                                    ))];
                                    return sources.length ? sources : ['youtube', 'soundcloud'];
                                }
                            } catch {
                                log.warning(`Invalid music source configuration for server ${serverId}.`);
                            }
                            return ['youtube', 'soundcloud'];
                        })(),
                        admin_channels: adminChannels,
                        birthday_channels: birthdayChannels,
                        forbidden_channels: forbiddenChannels
                    };
                } catch (error) {
                    log.warning(`Error loading settings for server ${serverId}: ${error}`);
                    return false;
                }
            }
        );
    }

    async invalidateSettingsCache(serverId: string): Promise<void>
    {
        await redisCache.delete(serverSettingsCacheKey(serverId));
    }

    async save(fields: Record<string, unknown> = {}, options: saveOptions = {}): Promise<any>
    {
        const saved = await super.save(fields, options);
        const serverId = typeof fields.id === 'string' ? fields.id : this.id;
        if (saved !== false && serverId) {
            await this.invalidateSettingsCache(serverId);
        }
        return saved;
    }
}
