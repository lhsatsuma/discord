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

import {v7 as uuidV7} from 'uuid';
import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    Colors,
    ComponentType,
    EmbedBuilder,
    MessageFlags,
    ModalBuilder,
    SlashCommandSubcommandBuilder,
    TextInputBuilder,
    TextInputStyle,
    type ButtonInteraction,
    type ChatInputCommandInteraction,
    type Message,
    type User,
} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import log from '#includes/log.ts';
import {safeEditMessage} from '#includes/utils.ts';
import {registerHangmanGame, unregisterHangmanGame} from '#includes/games/hangmanActiveGames.ts';
import model_servers from '#models/server.ts';
import model_hangman_words from '#models/hangman_words.ts';
import type {hangmanPlayerResult, hangmanWordRecord} from '#models/hangman_words.ts';

const MAX_WRONG_GUESSES = 6;
const MAX_HINTS = 4;
const GAME_IDLE_TIMEOUT_MS = 10 * 60 * 1000;
const INVITATION_TIMEOUT_MS = 60 * 1000;
const difficultyNames = ['EASY', 'MEDIUM', 'HARD'] as const;
const isLetter = (value: string): boolean => /^\p{L}$/u.test(value);
const letterKey = (value: string): string => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
const wordKey = (value: string): string => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

type GameEndReason = 'won' | 'lost' | 'timeout';
type PlayerState = {user: User; guesses: number; wrongGuesses: number; hintsUsed: number};
type GameState = {
    id: string;
    word: hangmanWordRecord;
    players: PlayerState[];
    currentPlayerIndex: number;
    guessedLetters: Set<string>;
    guessedWords: Set<string>;
    wrongLetters: Set<string>;
    wrongWords: Set<string>;
    wrongGuessCount: number;
    hintsRevealed: number;
    winnerId: string | null;
    endReason: GameEndReason | null;
    startedAt: number;
};

export default class hangman_play extends appSubCommandBase
{
    cooldown = 3;
    parentName = 'hangman';
    name = 'play';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_PLAY_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_PLAY_DESCRIPTION'))
            .addIntegerOption(option => option
                .setName('difficulty')
                .setDescription(lang.translate(this.parentName, 'SUBCMD_PLAY_OPTION_DIFFICULTY'))
                .setRequired(true)
                .addChoices(...difficultyNames.map((name, index) => ({
                    name: lang.translate(this.parentName, `DIFFICULTY_${name}`),
                    value: index + 1,
                }))))
            .addUserOption(option => option
                .setName('against')
                .setDescription(lang.translate(this.parentName, 'SUBCMD_PLAY_OPTION_AGAINST'))
                .setRequired(false));

        return this;
    }

    async execute(interaction: ChatInputCommandInteraction): Promise<boolean>
    {
        const serverId = interaction.guildId;
        const difficulty = interaction.options.getInteger('difficulty');
        const opponent = interaction.options.getUser('against');
        if (!serverId || !difficulty || difficulty < 1 || difficulty > 3) {
            await interaction.reply({content: lang.translate('globals', 'CHANNEL_NOT_ALLOWED'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (opponent && (opponent.id === interaction.user.id || opponent.bot)) {
            await interaction.reply({content: lang.translate(this.parentName, 'PLAY_INVALID_OPPONENT'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        await interaction.deferReply();

        const settings = await new model_servers().getServerSettings(serverId);
        if (settings === false) {
            await interaction.editReply({content: lang.translate(this.parentName, 'PLAY_DATABASE_ERROR')});
            return true;
        }

        const word = await new model_hangman_words().randomWord(settings.locale, difficulty);
        if (word === false) {
            await interaction.editReply({content: lang.translate(this.parentName, 'PLAY_DATABASE_ERROR')});
            return true;
        }
        if (!word) {
            await interaction.editReply({content: lang.translate(this.parentName, 'PLAY_NO_WORDS')});
            return true;
        }

        const gameId = uuidV7();
        if (opponent) {
            const accepted = await this.inviteOpponent(interaction, opponent, difficulty, gameId);
            if (!accepted) return true;
        }

        const users = opponent ? [interaction.user, opponent] : [interaction.user];
        const state: GameState = {
            id: gameId,
            word,
            players: users.map(user => ({user, guesses: 0, wrongGuesses: 0, hintsUsed: 0})),
            currentPlayerIndex: 0,
            guessedLetters: new Set(),
            guessedWords: new Set(),
            wrongLetters: new Set(),
            wrongWords: new Set(),
            wrongGuessCount: 0,
            hintsRevealed: 0,
            winnerId: null,
            endReason: null,
            startedAt: Date.now(),
        };

        registerHangmanGame(gameId);
        try {
            await interaction.editReply({
                content: '',
                embeds: [this.renderEmbed(state)],
                components: this.buildButtons(state),
                allowedMentions: {parse: []},
            });

            const message = await interaction.fetchReply() as Message;
            while (!state.endReason) {
                let button: ButtonInteraction;
                try {
                    button = await message.awaitMessageComponent({
                        componentType: ComponentType.Button,
                        filter: component => component.customId.startsWith(`hangman:${state.id}:`),
                        time: GAME_IDLE_TIMEOUT_MS,
                    });
                } catch {
                    state.endReason = 'timeout';
                    break;
                }

                const activePlayer = state.players[state.currentPlayerIndex];
                const actingPlayer = state.players.find(player => player.user.id === button.user.id);
                if (!actingPlayer) {
                    await button.reply({content: lang.translate(this.parentName, 'PLAY_NOT_PLAYER'), flags: [MessageFlags.Ephemeral]});
                    continue;
                }
                if (actingPlayer !== activePlayer) {
                    await button.reply({content: lang.translate(this.parentName, 'PLAY_NOT_YOUR_TURN', [activePlayer.user.username]), flags: [MessageFlags.Ephemeral]});
                    continue;
                }

                if (button.customId === `hangman:${state.id}:hint`) {
                    const availableHints = Math.min(MAX_HINTS, state.word.hints.length);
                    if (state.hintsRevealed >= availableHints) {
                        await button.reply({content: lang.translate(this.parentName, 'PLAY_HINT_LIMIT'), flags: [MessageFlags.Ephemeral]});
                        continue;
                    }
                    await button.deferUpdate();
                    state.hintsRevealed++;
                    actingPlayer.hintsUsed++;
                    this.advanceTurn(state);
                    if (!await safeEditMessage(message, {embeds: [this.renderEmbed(state)], components: this.buildButtons(state)}, 'Hangman game')) {
                        state.endReason = 'timeout';
                        break;
                    }
                    continue;
                }

                if (button.customId !== `hangman:${state.id}:guess`) continue;
                const modalId = `hangman-guess:${state.id}:${button.user.id}`;
                const input = new TextInputBuilder()
                    .setCustomId('letter')
                    .setLabel(lang.translate(this.parentName, 'PLAY_GUESS_INPUT_LABEL'))
                    .setPlaceholder(lang.translate(this.parentName, 'PLAY_GUESS_INPUT_PLACEHOLDER'))
                    .setStyle(TextInputStyle.Short)
                    .setMaxLength(255)
                    .setRequired(true);
                const modal = new ModalBuilder()
                    .setCustomId(modalId)
                    .setTitle(lang.translate(this.parentName, 'PLAY_GUESS_MODAL_TITLE'))
                    .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
                try {
                    await button.showModal(modal);
                } catch (error) {
                    log.warning(`Could not open Hangman guess form for game ${state.id}: ${error}`);
                    if (!button.replied && !button.deferred) {
                        await button.reply({
                            content: lang.translate(this.parentName, 'PLAY_GUESS_MODAL_FAILED'),
                            flags: [MessageFlags.Ephemeral],
                        }).catch(replyError => {
                            log.warning(`Could not report Hangman guess form error for game ${state.id}: ${replyError}`);
                        });
                    }
                    continue;
                }

                const submitted = await button.awaitModalSubmit({
                    time: 60_000,
                    filter: candidate => candidate.customId === modalId && candidate.user.id === button.user.id,
                }).catch(() => null);
                if (!submitted) continue;

                const rawGuess = submitted.fields.getTextInputValue('letter').trim();
                const letters = Array.from(rawGuess);
                if (letters.length === 1 && isLetter(letters[0])) {
                    const guess = letterKey(letters[0]);
                    if (state.guessedLetters.has(guess)) {
                        await submitted.reply({content: lang.translate(this.parentName, 'PLAY_REPEAT_GUESS'), flags: [MessageFlags.Ephemeral]});
                        continue;
                    }

                    await submitted.deferUpdate();
                    state.guessedLetters.add(guess);
                    actingPlayer.guesses++;
                    if (Array.from(state.word.word).some(letter => isLetter(letter) && letterKey(letter) === guess)) {
                        if (this.isSolved(state)) {
                            state.winnerId = actingPlayer.user.id;
                            state.endReason = 'won';
                        }
                    } else {
                        state.wrongLetters.add(guess);
                        state.wrongGuessCount++;
                        actingPlayer.wrongGuesses++;
                        if (state.wrongGuessCount >= MAX_WRONG_GUESSES) state.endReason = 'lost';
                    }
                } else {
                    const guessedWord = wordKey(rawGuess);
                    if (!guessedWord) {
                        await submitted.reply({content: lang.translate(this.parentName, 'PLAY_INVALID_GUESS'), flags: [MessageFlags.Ephemeral]});
                        continue;
                    }
                    if (state.guessedWords.has(guessedWord)) {
                        await submitted.reply({content: lang.translate(this.parentName, 'PLAY_REPEAT_GUESS'), flags: [MessageFlags.Ephemeral]});
                        continue;
                    }

                    await submitted.deferUpdate();
                    state.guessedWords.add(guessedWord);
                    actingPlayer.guesses++;
                    if (guessedWord === wordKey(state.word.word)) {
                        for (const letter of Array.from(state.word.word).filter(isLetter)) {
                            state.guessedLetters.add(letterKey(letter));
                        }
                        state.winnerId = actingPlayer.user.id;
                        state.endReason = 'won';
                    } else {
                        state.wrongWords.add(guessedWord);
                        state.wrongGuessCount++;
                        actingPlayer.wrongGuesses++;
                        if (state.wrongGuessCount >= MAX_WRONG_GUESSES) state.endReason = 'lost';
                    }
                }

                if (!state.endReason) this.advanceTurn(state);
                if (!await safeEditMessage(message, {embeds: [this.renderEmbed(state)], components: this.buildButtons(state)}, 'Hangman game')) {
                    if (!state.endReason) state.endReason = 'timeout';
                    break;
                }
            }

            unregisterHangmanGame(gameId);
            const results = state.players.map(player => ({
                userId: player.user.id,
                username: player.user.username,
                totalGuessed: player.guesses,
                points: state.endReason === 'won' && state.winnerId === player.user.id
                    ? this.calculatePoints(state, player).total
                    : 0,
            }));
            const saved = await new model_hangman_words().recordResults(serverId, word.id, results);
            if (!saved) log.warning(`Could not save the result of hangman game ${state.id}.`);

            await safeEditMessage(message, {
                embeds: [this.renderEmbed(state, !saved)],
                components: [],
                allowedMentions: {parse: []},
            }, 'Hangman game');
            return true;
        } finally {
            unregisterHangmanGame(gameId);
        }
    }

    private async inviteOpponent(interaction: ChatInputCommandInteraction, opponent: User, difficulty: number, gameId: string): Promise<boolean>
    {
        const invitePrefix = `hangman-invite:${gameId}:`;
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId(`${invitePrefix}accept`).setLabel(lang.translate(this.parentName, 'PLAY_ACCEPT')).setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(`${invitePrefix}decline`).setLabel(lang.translate(this.parentName, 'PLAY_DECLINE')).setStyle(ButtonStyle.Secondary),
        );
        const difficultyName = lang.translate(this.parentName, `DIFFICULTY_${difficultyNames[difficulty - 1]}`);
        await interaction.editReply({
            embeds: [new EmbedBuilder()
                .setColor(Colors.Blurple)
                .setTitle(lang.translate(this.parentName, 'PLAY_INVITE_TITLE'))
                .setDescription(lang.translate(this.parentName, 'PLAY_INVITE_DESCRIPTION', [interaction.user.username, `<@${opponent.id}>`, difficultyName]))],
            components: [row],
            allowedMentions: {users: [opponent.id]},
        });
        const message = await interaction.fetchReply();
        const deadline = Date.now() + INVITATION_TIMEOUT_MS;

        while (Date.now() < deadline) {
            let response: ButtonInteraction;
            try {
                response = await message.awaitMessageComponent({
                    componentType: ComponentType.Button,
                    filter: component => component.customId.startsWith(invitePrefix),
                    time: Math.max(1, deadline - Date.now()),
                });
            } catch {
                await interaction.editReply({
                    embeds: [new EmbedBuilder().setColor(Colors.Orange).setTitle(lang.translate(this.parentName, 'PLAY_INVITE_TITLE')).setDescription(lang.translate(this.parentName, 'PLAY_INVITE_EXPIRED'))],
                    components: [],
                });
                return false;
            }

            if (response.user.id !== opponent.id) {
                await response.reply({content: lang.translate(this.parentName, 'PLAY_NOT_INVITED', [opponent.username]), flags: [MessageFlags.Ephemeral]});
                continue;
            }

            await response.deferUpdate();
            if (response.customId === `${invitePrefix}decline`) {
                await interaction.editReply({
                    embeds: [new EmbedBuilder().setColor(Colors.Orange).setTitle(lang.translate(this.parentName, 'PLAY_INVITE_TITLE')).setDescription(lang.translate(this.parentName, 'PLAY_INVITE_DECLINED', [opponent.username]))],
                    components: [],
                });
                return false;
            }

            await interaction.editReply({
                embeds: [new EmbedBuilder().setColor(Colors.Green).setTitle(lang.translate(this.parentName, 'PLAY_INVITE_TITLE')).setDescription(lang.translate(this.parentName, 'PLAY_INVITE_ACCEPTED'))],
                components: [],
            });
            return true;
        }

        await interaction.editReply({
            embeds: [new EmbedBuilder().setColor(Colors.Orange).setTitle(lang.translate(this.parentName, 'PLAY_INVITE_TITLE')).setDescription(lang.translate(this.parentName, 'PLAY_INVITE_EXPIRED'))],
            components: [],
        });
        return false;
    }

    private advanceTurn(state: GameState): void
    {
        if (state.players.length > 1) state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
    }

    private isSolved(state: GameState): boolean
    {
        return Array.from(state.word.word)
            .filter(isLetter)
            .every(letter => state.guessedLetters.has(letterKey(letter)));
    }

    private calculatePoints(state: GameState, player: PlayerState): {base: number; bonus: number; penalties: number; total: number}
    {
        const difficulty = state.word.difficulty;
        const base = difficulty * 100;
        const bonus = difficulty * 10 * (MAX_WRONG_GUESSES - state.wrongGuessCount);
        const penalties = player.hintsUsed * difficulty * 5 + player.wrongGuesses * difficulty * 10;
        return {base, bonus, penalties, total: Math.max(0, base + bonus - penalties)};
    }

    private renderEmbed(state: GameState, scoreSaveFailed = false): EmbedBuilder
    {
        const isFinal = state.endReason !== null;
        const difficulty = lang.translate(this.parentName, `DIFFICULTY_${difficultyNames[state.word.difficulty - 1]}`);
        const wordDisplay = Array.from(state.word.word)
            .map(letter => !isLetter(letter) || state.guessedLetters.has(letterKey(letter)) ? letter.toLocaleUpperCase() : '_')
            .join(' ');
        const guessed = state.guessedLetters.size
            ? Array.from(state.guessedLetters).map(letter => letter.toLocaleUpperCase()).sort().join(', ')
            : lang.translate(this.parentName, 'PLAY_NO_GUESSES');
        const currentPlayer = state.players[state.currentPlayerIndex];
        const embed = new EmbedBuilder()
            .setColor(state.endReason === 'won' ? Colors.Green : state.endReason ? Colors.Orange : Colors.Blurple)
            .setTitle(lang.translate(this.parentName, state.endReason === 'won' ? 'PLAY_WIN_TITLE' : state.endReason === 'lost' ? 'PLAY_LOSS_TITLE' : 'PLAY_TITLE', [difficulty]))
            .setDescription(`${lang.translate(this.parentName, 'PLAY_BOARD', [wordDisplay])}\n\n${isFinal ? this.endDescription(state) : lang.translate(this.parentName, 'PLAY_TURN', [currentPlayer.user.username])}`)
            .addFields(
                {name: lang.translate(this.parentName, 'PLAY_WRONG_GUESSES'), value: `${state.wrongGuessCount}/${MAX_WRONG_GUESSES}`, inline: true},
                {name: lang.translate(this.parentName, 'PLAY_WRONG_LETTERS'), value: state.wrongLetters.size ? Array.from(state.wrongLetters).map(letter => letter.toLocaleUpperCase()).sort().join(', ') : lang.translate(this.parentName, 'PLAY_NO_GUESSES'), inline: true},
                {name: lang.translate(this.parentName, 'PLAY_WRONG_WORDS'), value: state.wrongWords.size ? Array.from(state.wrongWords).map(word => `**${word.toLocaleUpperCase()}**`).join(', ').slice(0, 1024) : lang.translate(this.parentName, 'PLAY_NO_GUESSES'), inline: true},
                {name: lang.translate(this.parentName, 'PLAY_HINT_COUNT'), value: `${state.hintsRevealed}/${Math.min(MAX_HINTS, state.word.hints.length)}`, inline: true},
                {name: lang.translate(this.parentName, 'PLAY_GUESSED_LETTERS'), value: guessed.slice(0, 1024), inline: false},
            );

        const visibleHints = state.word.hints.slice(0, isFinal ? MAX_HINTS : state.hintsRevealed);
        if (visibleHints.length) {
            embed.addFields({
                name: lang.translate(this.parentName, isFinal ? 'PLAY_ALL_HINTS' : 'PLAY_HINTS_REVEALED'),
                value: visibleHints.map((hint, index) => lang.translate(this.parentName, 'PLAY_HINT_ITEM', [index + 1, hint])).join('\n').slice(0, 1024),
                inline: false,
            });
        }

        if (isFinal) {
            embed.addFields({name: lang.translate(this.parentName, 'PLAY_FULL_WORD'), value: `**${state.word.word.toLocaleUpperCase()}**`, inline: false});
            if (state.endReason === 'won' && state.winnerId) {
                const winner = state.players.find(player => player.user.id === state.winnerId);
                if (winner) {
                    const score = this.calculatePoints(state, winner);
                    embed.addFields(
                        {name: lang.translate(this.parentName, 'PLAY_POINTS'), value: `${winner.user.username}: **${score.total}**`, inline: true},
                        {name: '\u200b', value: lang.translate(this.parentName, 'PLAY_SCORE_BREAKDOWN', [score.base, score.bonus, score.penalties]), inline: true},
                    );
                }
            }
            if (scoreSaveFailed) embed.setFooter({text: lang.translate(this.parentName, 'PLAY_SCORE_SAVE_FAILED')});
        }
        return embed;
    }

    private endDescription(state: GameState): string
    {
        if (state.endReason === 'won') {
            const winner = state.players.find(player => player.user.id === state.winnerId);
            return lang.translate(this.parentName, 'PLAY_WIN_DESCRIPTION', [winner?.user.username ?? '']);
        }
        return lang.translate(this.parentName, state.endReason === 'lost' ? 'PLAY_LOSS_DESCRIPTION' : 'PLAY_TIMEOUT_DESCRIPTION');
    }

    private buildButtons(state: GameState): ActionRowBuilder<ButtonBuilder>[]
    {
        const hintLimit = Math.min(MAX_HINTS, state.word.hints.length);
        return [new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
                .setCustomId(`hangman:${state.id}:guess`)
                .setLabel(lang.translate(this.parentName, 'PLAY_GUESS_BUTTON'))
                .setStyle(ButtonStyle.Primary)
                .setDisabled(state.endReason !== null),
            new ButtonBuilder()
                .setCustomId(`hangman:${state.id}:hint`)
                .setLabel(lang.translate(this.parentName, 'PLAY_HINT_BUTTON'))
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(state.endReason !== null || state.hintsRevealed >= hintLimit),
        )];
    }
}
