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

import {Events, MessageFlags, type ModalSubmitInteraction} from "discord.js";
import log from '#includes/log.ts';
import lang, { DEFAULT_LOCALE } from '#includes/lang.ts';
import model_servers from '#models/server.ts';
import entryPointApp from "#src/entryPointApp.ts";
import {isHangmanGameActive} from '#includes/games/hangmanActiveGames.ts';

export default class InteractionCreate
{
    main: entryPointApp;

    constructor(main: entryPointApp)
    {
        this.main = main;
    }

    init()
    {
        this.main.on(Events.InteractionCreate, async (interaction) => {
            if (!interaction.isModalSubmit()) return;

            const hangmanMatch = interaction.customId.match(/^hangman-guess:([^:]+):/);
            if (hangmanMatch) {
                if (isHangmanGameActive(hangmanMatch[1])) return;
                const settings = interaction.guildId
                    ? await new model_servers().getServerSettings(interaction.guildId)
                    : false;
                await lang.runWithLocale(settings === false ? DEFAULT_LOCALE : settings.locale, async () => {
                    await interaction.reply({
                        content: lang.translate('hangman', 'PLAY_GAME_EXPIRED'),
                        flags: [MessageFlags.Ephemeral],
                    }).catch(error => log.warning(`Could not respond to an expired Hangman modal: ${error}`));
                });
                return;
            }

            const settings = interaction.guildId
                ? await new model_servers().getServerSettings(interaction.guildId)
                : false;
            await lang.runWithLocale(
                settings === false ? DEFAULT_LOCALE : settings.locale,
                () => this.handleModal(interaction)
            );
        });
    }

    private async handleModal(interaction: ModalSubmitInteraction): Promise<void>
    {
        if (!interaction.customId.startsWith('modal_')) {
            return;
        }

        const modalKey = interaction.customId.split(':', 1)[0];
        const modalClass = this.main.modals.get(interaction.customId) ?? this.main.modals.get(modalKey);
        if (!modalClass) {
            log.warning(lang.translate('system', 'MODAL_NOT_FOUND', [interaction.customId]));
            await interaction.reply({
                content: lang.translate('system', 'MODAL_NOT_FOUND'),
                flags: [MessageFlags.Ephemeral]
            });
            return;
        }

        const interactionKey = `[${interaction.guild?.name}#${interaction.channelId}@${interaction.user.username}]`;
        let optionsText = '';
        for (const [key, value] of interaction.fields.fields) {
            const optionValue = 'value' in value
                ? value.value
                : 'values' in value
                    ? value.values.join(', ')
                    : '';
            optionsText += ` [${key}::${optionValue}]`;
        }

        log.debug(`${interactionKey}[MDL] ${modalClass.commandName}${optionsText}`);

        try {
            const result = await modalClass.execute(interaction);
            if (result === false && interaction.isRepliable() && !interaction.deferred) {
                log.warning(lang.translate('system', 'MODAL_EXECUTE_FAILED', [interaction.customId]));
                await interaction.reply({
                    content: lang.translate('system', 'MODAL_EXECUTE_FAILED'),
                    flags: [MessageFlags.Ephemeral]
                });
            }
        } catch (error) {
            log.warning('Error executing command: '+error);
            if (!interaction.replied) {
                const response = {
                    content: lang.translate('system', 'MODAL_EXECUTE_FAILED'),
                };
                if (interaction.deferred) {
                    await interaction.editReply(response);
                } else {
                    await interaction.reply({...response, flags: [MessageFlags.Ephemeral]});
                }
            }
        }
    }
}
