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

declare global{
    var entryMode: string;
    var startTimeApp: Date;   
}

const isShard = process.env.SHARDING_MANAGER === 'true';
const shardIds = isShard ? JSON.parse(process.env.SHARDS ?? '[]') as number[] : [];
globalThis.entryMode = isShard ? `app-shard-${shardIds[0] ?? 'unknown'}` : 'app-manager';
globalThis.startTimeApp = new Date();
const {default: log} = await import('#includes/log.ts');
process.on('unhandledRejection', (reason) => {
    log.fatal(`Unhandled promise rejection: ${reason instanceof Error ? reason.stack ?? reason.message : String(reason)}`);
});

if (isShard) {
    const {default: entryPointApp} = await import('#src/entryPointApp.ts');
    const main = new entryPointApp();
    try {
        await main.init();
    } catch (e) {
        log.err(`Error initializing app shard ${shardIds[0] ?? 'unknown'}: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
        await log.flush();
        process.exit(1);
    }
} else {
    const {ShardingManager} = await import('discord.js');
    const {default: config} = await import('#includes/config.ts');
    const manager = new ShardingManager(process.argv[1], {
        token: config.DISCORD_BOT_TOKEN,
        totalShards: 'auto',
        mode: 'process',
        respawn: true,
        execArgv: process.execArgv,
    });
    manager.on('shardCreate', shard => {
        log.info(`Launched bot shard ${shard.id}.`);
        shard.on('ready', () => log.info(`Bot shard ${shard.id} is ready.`));
        shard.on('death', () => log.warning(`Bot shard ${shard.id} stopped.`));
    });
    try {
        await manager.spawn({timeout: -1});
    } catch (e) {
        log.fatal(`Could not start bot shards: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
        await log.flush();
        process.exit(1);
    }
}
