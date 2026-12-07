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

import {LabelBuilder, MessageFlags, TextInputBuilder, TextInputStyle, type ModalSubmitInteraction} from 'discord.js';
import appModalBase from '#includes/commands/appModalBase.ts';
import lang from '#includes/lang.ts';
import log from '#includes/log.ts';
import {getHangmanGameSession, isHangmanGameActive} from '#includes/games/hangmanActiveGames.ts';
import {isLetter, letterKey, MAX_WRONG_GUESSES, wordKey} from '#includes/games/hangmanText.ts';
import {safeEditMessage} from '#includes/utils.ts';

export default class modal_hangman_guess extends appModalBase
{
    parentName = 'hangman';
    name = 'guess';

    async build()
    {
        if (!this.builded) throw new Error('Hangman guess modal must be initialized before building components.');
        this.builded
            .setTitle(lang.translate(this.parentName, 'PLAY_GUESS_MODAL_TITLE'))
            .addLabelComponents(new LabelBuilder()
            .setLabel(lang.translate(this.parentName, 'PLAY_GUESS_INPUT_LABEL'))
            .setTextInputComponent(new TextInputBuilder()
                .setCustomId('letter')
                .setStyle(TextInputStyle.Short)
                .setPlaceholder(lang.translate(this.parentName, 'PLAY_GUESS_INPUT_PLACEHOLDER'))
                .setMaxLength(255)
                .setRequired(true)));
        return this;
    }

    async execute(interaction: ModalSubmitInteraction)
    {
        const [, gameId, ownerId] = interaction.customId.split(':');
        if (!gameId || !isHangmanGameActive(gameId)) {
            await this.replyEphemeral(interaction, lang.translate(this.parentName, 'PLAY_GAME_EXPIRED'));
            return true;
        }

        const session = getHangmanGameSession(gameId);
        const {state} = session ?? {};
        if (!session || !state || state.endReason || state.guessModalId !== interaction.customId || ownerId !== interaction.user.id) {
            await this.replyEphemeral(interaction, lang.translate(this.parentName, 'PLAY_GUESS_MODAL_EXPIRED'));
            return true;
        }

        const player = state.players.find(candidate => candidate.user.id === interaction.user.id);
        if (!player) {
            state.guessModalId = null;
            await this.replyEphemeral(interaction, lang.translate(this.parentName, 'PLAY_NOT_PLAYER'));
            return true;
        }
        const activePlayer = state.players[state.currentPlayerIndex];
        if (player !== activePlayer) {
            state.guessModalId = null;
            await this.replyEphemeral(interaction, lang.translate(this.parentName, 'PLAY_NOT_YOUR_TURN', [activePlayer.user.username]));
            return true;
        }

        const rawGuess = interaction.fields.getTextInputValue('letter').trim();
        const letters = Array.from(rawGuess);
        if (letters.length === 1 && isLetter(letters[0])) {
            const guess = letterKey(letters[0]);
            if (state.guessedLetters.has(guess)) {
                state.guessModalId = null;
                await this.replyEphemeral(interaction, lang.translate(this.parentName, 'PLAY_REPEAT_GUESS'));
                return true;
            }

            await interaction.deferUpdate();
            state.guessedLetters.add(guess);
            player.guesses++;
            if (Array.from(state.word.word).some(letter => isLetter(letter) && letterKey(letter) === guess)) {
                if (session.isSolved()) {
                    state.winnerId = player.user.id;
                    state.endReason = 'won';
                }
            } else {
                state.wrongLetters.add(guess);
                state.wrongGuessCount++;
                player.wrongGuesses++;
                if (state.wrongGuessCount >= MAX_WRONG_GUESSES) state.endReason = 'lost';
            }
        } else {
            const guessedWord = wordKey(rawGuess);
            if (!guessedWord) {
                state.guessModalId = null;
                await this.replyEphemeral(interaction, lang.translate(this.parentName, 'PLAY_INVALID_GUESS'));
                return true;
            }
            if (state.guessedWords.has(guessedWord)) {
                state.guessModalId = null;
                await this.replyEphemeral(interaction, lang.translate(this.parentName, 'PLAY_REPEAT_GUESS'));
                return true;
            }

            await interaction.deferUpdate();
            state.guessedWords.add(guessedWord);
            player.guesses++;
            if (guessedWord === wordKey(state.word.word)) {
                for (const letter of Array.from(state.word.word).filter(isLetter)) {
                    state.guessedLetters.add(letterKey(letter));
                }
                state.winnerId = player.user.id;
                state.endReason = 'won';
            } else {
                state.wrongWords.add(guessedWord);
                state.wrongGuessCount++;
                player.wrongGuesses++;
                if (state.wrongGuessCount >= MAX_WRONG_GUESSES) state.endReason = 'lost';
            }
        }

        if (!state.endReason) session.advanceTurn();
        const updated = await safeEditMessage(session.message, {
            embeds: [session.renderEmbed()],
            components: session.buildButtons(),
        }, 'Hangman game');
        state.guessModalId = null;
        if (!updated && !state.endReason) state.endReason = 'timeout';
        if (state.endReason) session.notifyEnded();
        return true;
    }

    private async replyEphemeral(interaction: ModalSubmitInteraction, content: string): Promise<void>
    {
        await interaction.reply({content, flags: [MessageFlags.Ephemeral]}).catch(error => {
            log.warning(`Could not respond to a Hangman guess form: ${error}`);
        });
    }
}
