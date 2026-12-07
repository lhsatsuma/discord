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
    EmbedBuilder,
    MessageFlags,
    SlashCommandSubcommandBuilder,
    type ColorResolvable,
    type ChatInputCommandInteraction,
    type Message,
} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import log from '#includes/log.ts';
import {safeEditMessage} from '#includes/utils.ts';
import {registerButtonSession} from '#includes/buttonSessions.ts';
import model_game_rankings from '#models/game_rankings.ts';

type Card = {rank: number; suit: string};
type Outcome = 'natural' | 'win' | 'loss' | 'push' | 'bust' | 'timeout';

const bets = [100, 250, 500] as const;
const suits = ['\u2660', '\u2665', '\u2666', '\u2663'];
const gameDuration = 5 * 60_000;

export default class blackjack_play extends appSubCommandBase
{
    parentName = 'blackjack';
    name = 'play';
    cooldown = 3;
    deferBeforeExecute = false;

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_PLAY_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_PLAY_DESCRIPTION'))
            .addIntegerOption(option => option
                .setName(lang.translate(this.parentName, 'OPTION_BET_NAME'))
                .setDescription(lang.translate(this.parentName, 'OPTION_BET_DESCRIPTION'))
                .setRequired(true)
                .addChoices(...bets.map(bet => ({
                    name: lang.translate(this.parentName, `BET_${bet}`),
                    value: bet,
                }))));
        return this;
    }

    async execute(interaction: ChatInputCommandInteraction): Promise<boolean>
    {
        const serverId = interaction.guildId;
        const bet = interaction.options.getInteger(lang.translate(this.parentName, 'OPTION_BET_NAME'));
        if (!serverId || !bets.includes(bet as typeof bets[number])) {
            await interaction.reply({content: lang.translate(this.parentName, 'SERVER_ONLY'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        const rankings = new model_game_rankings();
        const spent = await rankings.spendPoints(serverId, interaction.user.id, bet!);
        if (spent === 'insufficient') {
            await interaction.reply({
                content: lang.translate(this.parentName, 'INSUFFICIENT_POINTS', [bet!.toLocaleString(lang.locale)]),
                flags: [MessageFlags.Ephemeral],
            });
            return true;
        }
        if (spent === false) {
            await interaction.reply({content: lang.translate('globals', 'DB_ERROR'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        let handFinished = false;
        try {
            await interaction.deferReply();
            const deck = this.createDeck();
            const playerHand = [deck.pop()!, deck.pop()!];
            const dealerHand = [deck.pop()!, deck.pop()!];
            let outcome: Outcome | null = null;
            let payout = 0;

            const playerNatural = this.isNatural(playerHand);
            const dealerNatural = this.isNatural(dealerHand);
            if (playerNatural && dealerNatural) {
                outcome = 'push';
                payout = bet!;
            } else if (playerNatural) {
                outcome = 'natural';
                payout = bet! * 2.5;
            } else if (dealerNatural) {
                outcome = 'loss';
            }

            let message: Message | null = null;
            if (!outcome) {
                let resolveHand!: (finalOutcome: Outcome) => void;
                const handEnded = new Promise<Outcome>(resolve => { resolveHand = resolve; });
                let handResolved = false;
                let timeout: NodeJS.Timeout | null = null;
                let unregisterSession = () => {};
                const finishHand = (finalOutcome: Outcome) => {
                    if (handResolved) return;
                    handResolved = true;
                    outcome = finalOutcome;
                    if (timeout) clearTimeout(timeout);
                    unregisterSession();
                    resolveHand(finalOutcome);
                };
                const resetHandTimeout = () => {
                    if (timeout) clearTimeout(timeout);
                    timeout = setTimeout(() => finishHand('timeout'), gameDuration);
                };
                unregisterSession = registerButtonSession(interaction.id, async button => {
                    resetHandTimeout();
                    if (button.user.id !== interaction.user.id) {
                        await button.reply({content: lang.translate(this.parentName, 'NOT_PLAYER'), flags: [MessageFlags.Ephemeral]});
                        return;
                    }
                    await button.deferUpdate();

                    if (button.customId.endsWith(':hit')) {
                        playerHand.push(deck.pop()!);
                        if (this.handValue(playerHand) > 21) {
                            finishHand('bust');
                        } else if (this.handValue(playerHand) === 21) {
                            const result = this.playDealer(dealerHand, deck, this.handValue(playerHand));
                            if (result === 'win') payout = bet! * 2;
                            if (result === 'push') payout = bet!;
                            finishHand(result);
                        }
                    } else if (button.customId.endsWith(':stand')) {
                        const result = this.playDealer(dealerHand, deck, this.handValue(playerHand));
                        if (result === 'win') payout = bet! * 2;
                        if (result === 'push') payout = bet!;
                        finishHand(result);
                    }

                    if (!outcome && message) {
                        const updated = await safeEditMessage(message, {
                            embeds: [this.renderHand(interaction.user.username, playerHand, dealerHand, bet!, true)],
                            components: [this.buildControls(interaction.id)],
                            allowedMentions: {parse: []},
                        }, 'Blackjack game');
                        if (!updated) finishHand('timeout');
                    }
                });
                resetHandTimeout();
                const initialMessage = await interaction.editReply({
                    embeds: [this.renderHand(interaction.user.username, playerHand, dealerHand, bet!, true)],
                    components: [this.buildControls(interaction.id)],
                    allowedMentions: {parse: []},
                }) as Message;
                message = initialMessage;
                outcome = await handEnded;
            }

            if (outcome === 'timeout') {
                payout = 0;
            }
            handFinished = true;
            const payoutSaved = payout === 0 || await rankings.addPoints(serverId, interaction.user.id, payout);
            if (!payoutSaved) {
                const refunded = await rankings.addPoints(serverId, interaction.user.id, bet!);
                if (!refunded) log.warning(`Could not refund failed Blackjack payout for ${serverId}/${interaction.user.id}.`);
            }
            const resultText = payoutSaved
                ? this.outcomeText(outcome!, bet!, payout)
                : lang.translate(this.parentName, 'PAYOUT_ERROR');
            const resultColor = outcome === 'win' || outcome === 'natural'
                ? Colors.Green
                : outcome === 'loss' || outcome === 'bust' ? Colors.Red : Colors.Orange;
            const finalEmbed = this.renderHand(interaction.user.username, playerHand, dealerHand, bet!, false, resultText, resultColor);
            const resultMessage = {embeds: [finalEmbed], components: [this.buildControls(interaction.id, true)], allowedMentions: {parse: []}};
            if (interaction.deferred || interaction.replied) {
                await interaction.editReply(resultMessage);
            } else {
                await interaction.reply(resultMessage);
            }
            return true;
        } catch (error) {
            if (!handFinished) {
                const refunded = await rankings.addPoints(serverId, interaction.user.id, bet!);
                if (!refunded) log.warning(`Could not refund interrupted Blackjack wager for ${serverId}/${interaction.user.id}.`);
            }
            throw error;
        }
    }

    private createDeck(): Card[]
    {
        const deck = suits.flatMap(suit => Array.from({length: 13}, (_, index) => ({rank: index + 1, suit})));
        for (let index = deck.length - 1; index > 0; index--) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [deck[index], deck[swapIndex]] = [deck[swapIndex], deck[index]];
        }
        return deck;
    }

    private cardLabel(card: Card): string
    {
        const rank = card.rank === 1 ? 'A' : card.rank === 11 ? 'J' : card.rank === 12 ? 'Q' : card.rank === 13 ? 'K' : String(card.rank);
        return `${rank}${card.suit}`;
    }

    private handValue(hand: Card[]): number
    {
        let total = hand.reduce((sum, card) => sum + (card.rank === 1 ? 11 : Math.min(card.rank, 10)), 0);
        let aces = hand.filter(card => card.rank === 1).length;
        while (total > 21 && aces > 0) {
            total -= 10;
            aces--;
        }
        return total;
    }

    private isSoft17(hand: Card[]): boolean
    {
        const hardTotal = hand.reduce((sum, card) => sum + (card.rank === 1 ? 1 : Math.min(card.rank, 10)), 0);
        return hand.some(card => card.rank === 1) && hardTotal + 10 === 17;
    }

    private isNatural(hand: Card[]): boolean
    {
        return hand.length === 2 && this.handValue(hand) === 21;
    }

    private playDealer(hand: Card[], deck: Card[], playerTotal: number): Outcome
    {
        while (this.handValue(hand) < 17 || this.isSoft17(hand)) hand.push(deck.pop()!);
        const dealerTotal = this.handValue(hand);
        if (dealerTotal > 21 || playerTotal > dealerTotal) return 'win';
        if (playerTotal < dealerTotal) return 'loss';
        return 'push';
    }

    private buildControls(interactionId: string, disabled = false): ActionRowBuilder<ButtonBuilder>
    {
        return new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
                .setCustomId(`blackjack:${interactionId}:hit`)
                .setLabel(lang.translate(this.parentName, 'HIT'))
                .setStyle(ButtonStyle.Primary)
                .setDisabled(disabled),
            new ButtonBuilder()
                .setCustomId(`blackjack:${interactionId}:stand`)
                .setLabel(lang.translate(this.parentName, 'STAND'))
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(disabled),
        );
    }

    private renderHand(username: string, playerHand: Card[], dealerHand: Card[], bet: number, hideDealer: boolean, result?: string, color: ColorResolvable = Colors.Blurple): EmbedBuilder
    {
        const dealerCards = hideDealer
            ? `${this.cardLabel(dealerHand[0])}, ??`
            : dealerHand.map(card => this.cardLabel(card)).join(' ');
        const description = [
            lang.translate(this.parentName, 'PLAYER_HAND', [username, playerHand.map(card => this.cardLabel(card)).join(' '), this.handValue(playerHand)]),
            lang.translate(this.parentName, 'DEALER_HAND', [dealerCards, hideDealer ? '?' : this.handValue(dealerHand)]),
            lang.translate(this.parentName, 'WAGER', [bet.toLocaleString(lang.locale)]),
            result,
        ].filter(Boolean).join('\n\n');
        return new EmbedBuilder()
            .setColor(color)
            .setTitle(lang.translate(this.parentName, 'GAME_TITLE'))
            .setDescription(description);
    }

    private outcomeText(outcome: Outcome, bet: number, payout: number): string
    {
        const net = payout - bet;
        const amount = (value: number) => value.toLocaleString(lang.locale);
        switch (outcome) {
            case 'natural': return lang.translate(this.parentName, 'RESULT_NATURAL', [amount(payout), amount(net)]);
            case 'win': return lang.translate(this.parentName, 'RESULT_WIN', [amount(payout), amount(net)]);
            case 'loss': return lang.translate(this.parentName, 'RESULT_LOSS', [amount(bet)]);
            case 'bust': return lang.translate(this.parentName, 'RESULT_BUST', [amount(bet)]);
            case 'push': return lang.translate(this.parentName, 'RESULT_PUSH', [amount(bet)]);
            case 'timeout': return lang.translate(this.parentName, 'RESULT_TIMEOUT', [amount(bet)]);
        }
    }
}
