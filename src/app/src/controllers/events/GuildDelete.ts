import {Events} from 'discord.js';
import log from '#includes/log.ts';
import model_servers from '#models/server.ts';
import type entryPointApp from '#src/entryPointApp.ts';

export default class GuildDelete
{
    private readonly main: entryPointApp;

    constructor(main: entryPointApp)
    {
        this.main = main;
    }

    init(): void
    {
        this.main.on(Events.GuildDelete, async guild => {
            if (!guild.available) return;

            const updated = await new model_servers().setServerActive(guild.id, false);
            if (!updated) {
                log.warning(`Could not mark departed guild ${guild.id} as inactive.`);
            }
        });
    }
}
