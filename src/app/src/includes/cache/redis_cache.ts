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

import { createClient } from 'redis';
import config from '#includes/config.ts';
import log from '#includes/log.ts';

const createRedisClient = (url: string, password: string) => createClient({
    url,
    ...(password ? {password} : {}),
    socket: {
        connectTimeout: 1000,
        reconnectStrategy: (retries) => Math.min(250 * 2 ** retries, 10_000)
    }
});

type RedisClient = ReturnType<typeof createRedisClient>;
type LocalCacheEntry = {value: unknown; expiresAt: number};

const LOCAL_CACHE_TTL_MILLISECONDS = 5000;
const CONNECTION_CHECK_TIMEOUT_MILLISECONDS = 5000;

class redis_cache
{
    private client?: RedisClient;
    private subscriber?: RedisClient;
    private subscriberConnection?: Promise<void>;
    private subscriberRetry?: NodeJS.Timeout;
    private readonly subscriptions = new Map<string, (message: string) => void>();
    private connection?: Promise<RedisClient | undefined>;
    private readonly localCache = new Map<string, LocalCacheEntry>();
    private readonly pending = new Map<string, Promise<unknown>>();
    private readonly versions = new Map<string, number>();
    private unavailable = false;
    private retryAfter = 0;

    private warnUnavailable(error: unknown): void
    {
        if (this.unavailable) {
            return;
        }

        this.unavailable = true;
        this.retryAfter = Date.now() + 5000;
        log.warning(`Redis cache unavailable; using PostgreSQL directly: ${error}`);
    }

    async checkConnection(): Promise<boolean>
    {
        let timeout: NodeJS.Timeout | undefined;
        try {
            return await Promise.race([
                this.getClient().then(client => client?.isReady === true),
                new Promise<boolean>(resolve => {
                    timeout = setTimeout(
                        () => resolve(false),
                        CONNECTION_CHECK_TIMEOUT_MILLISECONDS
                    );
                })
            ]);
        } finally {
            if (timeout) {
                clearTimeout(timeout);
            }
        }
    }

    private async getClient(): Promise<RedisClient | undefined>
    {
        if (this.client?.isReady) {
            return this.client;
        }

        if (this.unavailable && Date.now() < this.retryAfter) {
            return undefined;
        }

        if (this.connection) {
            return this.connection;
        }

        if (this.client?.isOpen) {
            return undefined;
        }

        const client = createRedisClient(config.REDIS_URL, config.REDIS_PASSWORD);
        client.on('error', (error) => this.warnUnavailable(error));
        client.on('ready', () => {
            this.unavailable = false;
            this.retryAfter = 0;
        });
        this.client = client;

        const connection = client.connect()
            .then(() => {
                this.unavailable = false;
                this.retryAfter = 0;
                return client;
            })
            .catch((error: unknown) => {
                this.warnUnavailable(error);
                if (this.client === client) {
                    this.client = undefined;
                }
                return undefined;
            })
            .finally(() => {
                if (this.connection === connection) {
                    this.connection = undefined;
                }
            });

        this.connection = connection;
        return connection;
    }

    async getOrSet<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T>
    {
        const localEntry = this.localCache.get(key);
        if (localEntry && localEntry.expiresAt > Date.now()) {
            return localEntry.value as T;
        }
        if (localEntry) {
            this.localCache.delete(key);
        }

        const currentRequest = this.pending.get(key);
        if (currentRequest) {
            return currentRequest as Promise<T>;
        }

        const request = (async () => {
            let version = this.versions.get(key) ?? 0;
            log.debug(`[Redis][GET] Searching cache key: ${key}`);
            const client = await this.getClient();
            if (client?.isReady) {
                try {
                    const cached = await client.get(key);
                    if (cached !== null) {
                        if ((this.versions.get(key) ?? 0) === version) {
                            log.debug(`[Redis][GET] Cache hit for key: ${key}`);
                            const value = JSON.parse(cached) as T;
                            this.rememberLocally(key, value, ttlSeconds);
                            return value;
                        }
                    }
                    log.debug(`[Redis][GET] Cache miss for key: ${key}`);
                } catch (error) {
                    this.warnUnavailable(error);
                }
            } else {
                log.debug(`[Redis][GET] Skipped for key ${key}; Redis is unavailable.`);
            }

            while (true) {
                const loadVersion = version;
                const value = await load();
                if ((this.versions.get(key) ?? 0) !== loadVersion) {
                    version = this.versions.get(key) ?? 0;
                    continue;
                }

                if (client?.isReady && value !== false && value !== undefined) {
                    try {
                        await client.set(key, JSON.stringify(value), {EX: ttlSeconds});
                        log.debug(`[Redis][SET] Cached key: ${key} (TTL: ${ttlSeconds}s)`);
                    } catch (error) {
                        this.warnUnavailable(error);
                    }
                }

                if ((this.versions.get(key) ?? 0) !== loadVersion) {
                    version = this.versions.get(key) ?? 0;
                    log.debug(`[Redis][SET] Skipped key ${key}; cache invalidated during load.`);
                    continue;
                }

                if (value !== false && value !== undefined) {
                    this.rememberLocally(key, value, ttlSeconds);
                }
                return value;
            }
        })().finally(() => {
            if (this.pending.get(key) === request) {
                this.pending.delete(key);
                this.versions.delete(key);
            }
        });

        this.pending.set(key, request);
        return request;
    }

    async set<T>(key: string, value: T, ttlSeconds: number): Promise<boolean>
    {
        this.localCache.delete(key);
        const client = await this.getClient();
        if (!client?.isReady || ttlSeconds <= 0) return false;

        try {
            await client.set(key, JSON.stringify(value), {EX: ttlSeconds});
            log.debug(`[Redis][SET] Stored key: ${key} (TTL: ${ttlSeconds}s)`);
            return true;
        } catch (error) {
            this.warnUnavailable(error);
            return false;
        }
    }

    async get<T>(key: string): Promise<T | undefined>
    {
        const client = await this.getClient();
        if (!client?.isReady) return undefined;

        try {
            const value = await client.get(key);
            if (value === null) return undefined;
            return JSON.parse(value) as T;
        } catch (error) {
            this.warnUnavailable(error);
            return undefined;
        }
    }

    async delete(key: string): Promise<void>
    {
        log.debug(`[Redis][DEL] Deleting cache key: ${key}`);
        this.localCache.delete(key);
        if (this.pending.has(key)) {
            this.versions.set(key, (this.versions.get(key) ?? 0) + 1);
        }
        const client = await this.getClient();
        if (!client?.isReady) {
            log.debug(`[Redis][DEL] Skipped for key ${key}; Redis is unavailable.`);
            return;
        }

        try {
            const deleted = await client.del(key);
            log.debug(`[Redis][DEL] Deleted ${deleted} key(s): ${key}`);
        } catch (error) {
            this.warnUnavailable(error);
        }
    }

    async subscribe(channel: string, listener: (message: string) => void): Promise<void>
    {
        this.subscriptions.set(channel, listener);
        await this.ensureSubscriber();
    }

    private async ensureSubscriber(): Promise<void>
    {
        if (this.subscriber?.isReady) {
            await this.restoreSubscriptions(this.subscriber);
            return;
        }
        if (this.subscriberConnection) return this.subscriberConnection;

        const connection = (async () => {
            const publisher = await this.getClient();
            if (!publisher?.isReady) {
                this.scheduleSubscriberRetry();
                return;
            }

            const subscriber = publisher.duplicate();
            subscriber.on('error', (error) => {
                log.warning(`Redis subscription error: ${error}`);
            });
            subscriber.on('ready', () => {
                void this.restoreSubscriptions(subscriber).catch((error: unknown) => {
                    log.warning(`Could not restore Redis subscriptions: ${error}`);
                });
            });
            this.subscriber = subscriber;
            try {
                await subscriber.connect();
                await this.restoreSubscriptions(subscriber);
            } catch (error) {
                log.warning(`Could not connect Redis subscriber: ${error}`);
                if (this.subscriber === subscriber) this.subscriber = undefined;
                this.scheduleSubscriberRetry();
            }
        })().finally(() => {
            if (this.subscriberConnection === connection) this.subscriberConnection = undefined;
        });
        this.subscriberConnection = connection;
        return connection;
    }

    private async restoreSubscriptions(subscriber: RedisClient): Promise<void>
    {
        if (!subscriber.isReady) return;
        for (const [channel, listener] of this.subscriptions) {
            await subscriber.subscribe(channel, listener);
            log.info(`Subscribed to Redis channel: ${channel}`);
        }
    }

    private scheduleSubscriberRetry(): void
    {
        if (this.subscriberRetry) return;
        this.subscriberRetry = setTimeout(() => {
            this.subscriberRetry = undefined;
            void this.ensureSubscriber().catch((error: unknown) => {
                log.warning(`Could not reconnect Redis subscriber: ${error}`);
                this.scheduleSubscriberRetry();
            });
        }, 5000);
        this.subscriberRetry.unref();
    }

    private rememberLocally(key: string, value: unknown, ttlSeconds: number): void
    {
        const ttl = Math.min(ttlSeconds * 1000, LOCAL_CACHE_TTL_MILLISECONDS);
        if (ttl <= 0) return;

        if (this.localCache.size >= 1000) {
            const now = Date.now();
            for (const [cachedKey, entry] of this.localCache) {
                if (entry.expiresAt <= now) this.localCache.delete(cachedKey);
            }
            if (this.localCache.size >= 1000) {
                const oldestKey = this.localCache.keys().next().value;
                if (oldestKey !== undefined) this.localCache.delete(oldestKey);
            }
        }
        this.localCache.set(key, {value, expiresAt: Date.now() + ttl});
    }
}

const instance = new redis_cache();
export default instance;
