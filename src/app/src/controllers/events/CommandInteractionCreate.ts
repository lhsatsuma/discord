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

import {Events, MessageFlags, type ChatInputCommandInteraction} from "discord.js";
import log from '#includes/log.ts';
import cooldown from '#includes/cooldown.ts';
import lang, { DEFAULT_LOCALE } from '#includes/lang.ts';
import model_servers from '#models/server.ts';
import entryPointApp from "#src/entryPointApp.ts";

function isUnknownMessage(error: unknown): boolean
{
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 10008;
}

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
            if (!interaction.isChatInputCommand()) return;

            if (!interaction.guildId) {
                await interaction.reply({
                    content: 'Bot is only allowed on servers!',
                    flags: [MessageFlags.Ephemeral]
                });
                return;
            }
            try {
                const settings = await new model_servers().getServerSettings(interaction.guildId);
                await lang.runWithLocale(
                    settings === false ? DEFAULT_LOCALE : settings.locale,
                    () => this.handleCommand(interaction)
                );
            } catch (error) {
                log.warning(`Could not dispatch interaction ${interaction.id}: ${error}`);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({
                        content: lang.translate('globals', 'CMD_ERROR'),
                        flags: [MessageFlags.Ephemeral]
                    }).catch((replyError: unknown) => {
                        log.warning(`Could not reply to failed interaction ${interaction.id}: ${replyError}`);
                    });
                }
            }
        });
    }

    private async handleCommand(interaction: ChatInputCommandInteraction): Promise<void>
    {
        const subcommandName = interaction.options.getSubcommand(false);
        let command = this.main.commandsByLocale.get(lang.locale)?.get(interaction.commandName);
        if (!command || (subcommandName && !command.subcommands?.[subcommandName])) {
            for (const commands of this.main.commandsByLocale.values()) {
                const candidate = commands.get(interaction.commandName);
                if (
                    candidate
                    && (!subcommandName || candidate.subcommands?.[subcommandName])
                ) {
                    command = candidate;
                    break;
                }
            }
        }
        if (!command) {
            log.err('[Commands] Command not found: '+interaction.commandName);
            return;
        }

        let commandCooldownKey = interaction.commandName;
        let commandName = commandCooldownKey;
        let cooldownSeconds = command.cooldown;
        let optionsText = '';

        if (subcommandName) {
            commandCooldownKey += ':'+subcommandName;
            commandName += ':'+subcommandName;
            command = command.subcommands?.[subcommandName];
            if (!command) {
                log.err(`[Commands] Subcommand not found: ${interaction.commandName}:${subcommandName}`);
                return;
            }
            cooldownSeconds = command ? command.cooldown : 0;
        }

        const appendOptionValues = (options: typeof interaction.options.data) => {
            options.forEach((option) => {
                if (option.options?.length) {
                    appendOptionValues(option.options);
                } else if ('value' in option) {
                    optionsText += ` [${option.name}::${option.value}]`;
                }
            });
        };
        appendOptionValues(interaction.options.data);

        const interactionKey = `[${interaction.guild?.name}#${interaction.channelId}@${interaction.user.username}]`;
        log.debug(`${interactionKey}[CMD] ${commandName}${optionsText}`);

        const cooldownLeft = cooldownSeconds
            ? cooldown.checkUserCd(interaction.user.id, commandCooldownKey)
            : 0;
        if (cooldownLeft) {
            await interaction.reply({
                content: lang.translate('globals', 'CMD_COOLDOWN', [cooldownLeft]),
                flags: [MessageFlags.Ephemeral]
            });
            return;
        }

        const shouldDefer = command.deferBeforeExecute !== false;
        const deferEphemeral = command.deferEphemeral === true;
        let commandInteraction = interaction;
        let hasCommandResponse = () => interaction.replied || interaction.deferred;
        if (shouldDefer) {
            if (deferEphemeral) {
                await interaction.deferReply({flags: [MessageFlags.Ephemeral]});
            } else {
                await interaction.deferReply();
            }
            const deferredResponse = this.withDeferredReply(interaction, deferEphemeral);
            commandInteraction = deferredResponse.interaction;
            hasCommandResponse = deferredResponse.hasResponded;
        }
        try {
            const result = await command.execute(commandInteraction);
            if (!result && !hasCommandResponse()) {
                throw new Error('Command failed!');
            }
            if (cooldownSeconds) {
                cooldown.insertUserCd(interaction.user.id, commandCooldownKey, cooldownSeconds);
            }
        } catch (error) {
            const errorDetails = error instanceof Error ? error.stack ?? error.message : String(error);
            log.warning('Error executing command: ' + errorDetails);
            try {
                if (shouldDefer && !hasCommandResponse()) {
                    await commandInteraction.reply({
                        content: lang.translate('globals', 'CMD_ERROR'),
                        flags: [MessageFlags.Ephemeral]
                    });
                } else if (!shouldDefer && !interaction.replied && !interaction.deferred) {
                    await interaction.reply({
                        content: lang.translate('globals', 'CMD_ERROR'),
                        flags: [MessageFlags.Ephemeral]
                    });
                }
            } catch (responseError) {
                log.warning(`Could not send command error response: ${responseError}`);
            }
        }
    }

    private withDeferredReply(
        interaction: ChatInputCommandInteraction,
        deferredEphemeral: boolean
    ): {interaction: ChatInputCommandInteraction; hasResponded: () => boolean}
    {
        let response: Awaited<ReturnType<ChatInputCommandInteraction['fetchReply']>> | null = null;
        let hasResponded = false;

        const deferredInteraction = new Proxy(interaction, {
            get(target, property) {
                if (property === 'reply') {
                    return async (options: Parameters<ChatInputCommandInteraction['reply']>[0]) => {
                        const flags = typeof options === 'object' && options !== null && 'flags' in options
                            ? options.flags
                            : undefined;
                        const ephemeral = flags === MessageFlags.Ephemeral
                            || (typeof flags === 'number' && (flags & MessageFlags.Ephemeral) !== 0)
                            || (Array.isArray(flags) && flags.some(flag => flag === MessageFlags.Ephemeral || flag === 'Ephemeral'));
                        try {
                            if (deferredEphemeral) {
                                const editOptions = typeof options === 'object' && options !== null && 'flags' in options
                                    ? Object.fromEntries(Object.entries(options).filter(([key]) => key !== 'flags'))
                                    : options;
                                response = await target.editReply(editOptions as Parameters<ChatInputCommandInteraction['editReply']>[0]);
                            } else {
                                response = ephemeral
                                    ? await target.followUp(options)
                                    : await target.editReply(options as Parameters<ChatInputCommandInteraction['editReply']>[0]);
                            }
                        } catch (error) {
                            if (!isUnknownMessage(error)) throw error;
                            log.debug(`Deferred response for interaction ${target.id} was deleted before it could be updated.`);
                        }
                        hasResponded = true;
                        return response;
                    };
                }
                if (property === 'deferReply') {
                    return async () => undefined;
                }
                if (property === 'editReply') {
                    return async (options: Parameters<ChatInputCommandInteraction['editReply']>[0]) => {
                        hasResponded = true;
                        try {
                            return response ? await response.edit(options) : await target.editReply(options);
                        } catch (error) {
                            if (!isUnknownMessage(error)) throw error;
                            log.debug(`Deferred response for interaction ${target.id} was deleted before it could be updated.`);
                            return undefined;
                        }
                    };
                }
                if (property === 'followUp') {
                    return async (options: Parameters<ChatInputCommandInteraction['followUp']>[0]) => {
                        response = await target.followUp(options);
                        hasResponded = true;
                        return response;
                    };
                }
                if (property === 'fetchReply') {
                    return async () => response ?? target.fetchReply();
                }
                if (property === 'deleteReply') {
                    return async () => response ? response.delete() : target.deleteReply();
                }

                const value = Reflect.get(target, property, target);
                return typeof value === 'function' ? value.bind(target) : value;
            },
        });
        return {interaction: deferredInteraction, hasResponded: () => hasResponded};
    }
}
