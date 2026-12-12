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

import {Events, MessageFlags, type ButtonInteraction} from 'discord.js';
import type entryPointApp from '#src/entryPointApp.ts';
import lang, {DEFAULT_LOCALE} from '#includes/lang.ts';
import log from '#includes/log.ts';
import model_servers from '#models/server.ts';

export default class buttonInteractionCreate
{
    private readonly main: entryPointApp;

    constructor(main: entryPointApp)
    {
        this.main = main;
    }

    init(): void
    {
        this.main.on(Events.InteractionCreate, async interaction => {
            if (!interaction.isButton()) return;
            // pagination.djs handles these controls through its own collector.
            if (interaction.customId.startsWith('paginate-')) return;

            log.debug(`[${interaction.guild?.name}#${interaction.channelId}@${interaction.user.username}] [buttonInteraction] ${interaction.customId}`);
            const buttonId = interaction.customId.split(':', 1)[0];
            const settings = interaction.guildId
                ? await new model_servers().getServerSettings(interaction.guildId)
                : false;
            await lang.runWithLocale(
                settings === false ? DEFAULT_LOCALE : settings.locale,
                () => this.handleButton(interaction, buttonId)
            );
        });
    }

    private async handleButton(interaction: ButtonInteraction, buttonId: string): Promise<void>
    {
        try {
            const button = this.main.buttons.get(lang.locale)?.get(buttonId);
            if (!button) {
                log.warning(`Button handler not found for interaction: ${interaction.customId}`);
                await this.replyError(interaction);
                return;
            }
            log.debug(`[${interaction.guild?.id}][Button][${interaction.user.id}] ${button.buttonID}`);
            await button.execute(interaction);
        } catch (error) {
            log.warning(`Error executing button ${interaction.customId}: ${error}`);
            await this.replyError(interaction);
        }
    }

    private async replyError(interaction: ButtonInteraction): Promise<void>
    {
        try {
            if (interaction.deferred) {
                await interaction.editReply({content: lang.translate('globals', 'CMD_ERROR'), components: []});
            } else if (!interaction.replied) {
                await interaction.reply({content: lang.translate('globals', 'CMD_ERROR'), flags: [MessageFlags.Ephemeral]});
            }
        } catch (error) {
            log.warning(`Could not reply to button interaction ${interaction.id}: ${error}`);
        }
    }
}
