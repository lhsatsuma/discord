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
    type ChatInputCommandInteraction,
    type Message,
    type User,
} from 'discord.js';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';
import lang from '#includes/lang.ts';
import {safeEditMessage} from '#includes/utils.ts';
import {registerButtonSession} from '#includes/buttonSessions.ts';
import model_tic_tac_toe from '#models/tic_tac_toe.ts';
import type {ticTacToeDifficulty, ticTacToeMark, ticTacToeStatus} from '#models/tic_tac_toe.ts';

const difficulties = ['easy', 'medium', 'hard'] as const satisfies readonly ticTacToeDifficulty[];
const invitationTimeout = 60_000;
const gameTimeout = 10 * 60_000;
const winningLines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
] as const;

type GameState = {
    id: string;
    players: [User, User];
    board: ticTacToeMark[];
    currentPlayer: 0 | 1;
    botDifficulty: ticTacToeDifficulty | null;
    status: ticTacToeStatus;
    winnerId: string | null;
};

export default class tictactoe_play extends appSubCommandBase
{
    cooldown = 3;
    parentName = 'tictactoe';
    name = 'play';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_PLAY_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_PLAY_DESCRIPTION'))
            .addUserOption(option => option
                .setName('against')
                .setDescription(lang.translate(this.parentName, 'SUBCMD_PLAY_OPTION_AGAINST'))
                .setRequired(true))
            .addStringOption(option => option
                .setName('bot-difficulty')
                .setDescription(lang.translate(this.parentName, 'SUBCMD_PLAY_OPTION_BOT_DIFFICULTY'))
                .setRequired(false)
                .addChoices(...difficulties.map(difficulty => ({
                    name: lang.translate(this.parentName, `DIFFICULTY_${difficulty.toUpperCase()}`),
                    value: difficulty,
                }))));

        return this;
    }

    async execute(interaction: ChatInputCommandInteraction): Promise<boolean>
    {
        const serverId = interaction.guildId;
        const opponent = interaction.options.getUser('against', true);
        const selectedDifficulty = interaction.options.getString('bot-difficulty');
        const againstBot = opponent.id === interaction.client.user.id;

        if (!serverId || opponent.id === interaction.user.id || (opponent.bot && !againstBot)) {
            await interaction.reply({content: lang.translate(this.parentName, 'PLAY_INVALID_OPPONENT'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (againstBot && !selectedDifficulty) {
            await interaction.reply({content: lang.translate(this.parentName, 'PLAY_DIFFICULTY_REQUIRED'), flags: [MessageFlags.Ephemeral]});
            return true;
        }
        if (!againstBot && selectedDifficulty) {
            await interaction.reply({content: lang.translate(this.parentName, 'PLAY_DIFFICULTY_ONLY_BOT'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        const botDifficulty = againstBot && selectedDifficulty && difficulties.includes(selectedDifficulty as ticTacToeDifficulty)
            ? selectedDifficulty as ticTacToeDifficulty
            : null;
        if (againstBot && !botDifficulty) {
            await interaction.reply({content: lang.translate(this.parentName, 'PLAY_DIFFICULTY_REQUIRED'), flags: [MessageFlags.Ephemeral]});
            return true;
        }

        await interaction.deferReply();
        if (!againstBot && !await this.inviteOpponent(interaction, opponent)) return true;

        const state: GameState = {
            id: uuidV7(),
            players: [interaction.user, opponent],
            board: Array(9).fill(null) as ticTacToeMark[],
            currentPlayer: 0,
            botDifficulty,
            status: 'playing',
            winnerId: null,
        };
        const saved = await new model_tic_tac_toe().createGame({
            id: state.id,
            serverId,
            userId: interaction.user.id,
            username: interaction.user.username,
            against: opponent.id,
            difficulty: botDifficulty,
            board: state.board,
        });
        if (!saved) {
            await interaction.editReply({content: lang.translate(this.parentName, 'PLAY_DATABASE_ERROR')});
            return true;
        }

        let resolveGameEnd!: () => void;
        const gameEnded = new Promise<void>(resolve => { resolveGameEnd = resolve; });
        let gameResolved = false;
        let gameTimer: NodeJS.Timeout | null = null;
        let unregisterSession = () => {};
        const finishGame = () => {
            if (gameResolved) return;
            gameResolved = true;
            if (gameTimer) clearTimeout(gameTimer);
            unregisterSession();
            resolveGameEnd();
        };
        let saveFailed = false;
        const message = await interaction.editReply({embeds: [this.renderEmbed(state)], components: this.buildBoard(state), allowedMentions: {parse: []}}) as Message;
        const expireGame = async () => {
            state.status = 'timeout';
            saveFailed = !await new model_tic_tac_toe().updateGame(state.id, state.board, state.status, state.winnerId, Object.fromEntries(state.players.map(player => [player.id, player.username]))) || saveFailed;
            await safeEditMessage(message, {embeds: [this.renderEmbed(state, saveFailed)], components: this.buildBoard(state), allowedMentions: {parse: []}}, 'Tic-Tac-Toe game');
            finishGame();
        };
        const resetGameTimer = () => {
            if (gameTimer) clearTimeout(gameTimer);
            gameTimer = setTimeout(() => {
                void expireGame().catch(() => finishGame());
            }, gameTimeout);
        };
        unregisterSession = registerButtonSession(state.id, async button => {
            resetGameTimer();
            const playerIndex = state.players.findIndex(player => player.id === button.user.id);
            if (playerIndex < 0) {
                await button.reply({content: lang.translate(this.parentName, 'PLAY_NOT_PLAYER'), flags: [MessageFlags.Ephemeral]});
                return;
            }
            if (playerIndex !== state.currentPlayer) {
                await button.reply({content: lang.translate(this.parentName, 'PLAY_NOT_YOUR_TURN', [state.players[state.currentPlayer].username]), flags: [MessageFlags.Ephemeral]});
                return;
            }

            const cell = Number(button.customId.split(':').at(-1));
            if (!Number.isInteger(cell) || cell < 0 || cell > 8 || state.board[cell] !== null) {
                await button.reply({content: lang.translate(this.parentName, 'PLAY_CELL_TAKEN'), flags: [MessageFlags.Ephemeral]});
                return;
            }

            await button.deferUpdate();
            state.board[cell] = playerIndex === 0 ? 'X' : 'O';
            this.updateOutcome(state, playerIndex);
            if (state.status === 'playing' && !state.botDifficulty) state.currentPlayer = state.currentPlayer === 0 ? 1 : 0;
            else if (state.status === 'playing' && state.botDifficulty) state.currentPlayer = 1;

            saveFailed = !await new model_tic_tac_toe().updateGame(state.id, state.board, state.status, state.winnerId, Object.fromEntries(state.players.map(player => [player.id, player.username]))) || saveFailed;
            if (state.status === 'playing' && state.botDifficulty) {
                this.makeBotMove(state);
                saveFailed = !await new model_tic_tac_toe().updateGame(state.id, state.board, state.status, state.winnerId, Object.fromEntries(state.players.map(player => [player.id, player.username]))) || saveFailed;
            }
            const updated = await safeEditMessage(message, {embeds: [this.renderEmbed(state, saveFailed)], components: this.buildBoard(state), allowedMentions: {parse: []}}, 'Tic-Tac-Toe game');
            if (!updated && state.status === 'playing') state.status = 'timeout';
            if (state.status !== 'playing') finishGame();
        });
        resetGameTimer();
        await gameEnded;

        saveFailed = !await new model_tic_tac_toe().updateGame(state.id, state.board, state.status, state.winnerId, Object.fromEntries(state.players.map(player => [player.id, player.username]))) || saveFailed;
        await safeEditMessage(message, {embeds: [this.renderEmbed(state, saveFailed)], components: this.buildBoard(state, true), allowedMentions: {parse: []}}, 'Tic-Tac-Toe game');
        return true;
    }

    private async inviteOpponent(interaction: ChatInputCommandInteraction, opponent: User): Promise<boolean>
    {
        const inviteId = uuidV7();
        const prefix = `tictactoe-invite:${inviteId}:`;
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId(`${prefix}accept`).setLabel(lang.translate(this.parentName, 'PLAY_ACCEPT')).setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(`${prefix}decline`).setLabel(lang.translate(this.parentName, 'PLAY_DECLINE')).setStyle(ButtonStyle.Secondary),
        );
        let resolveInvite!: (accepted: boolean) => void;
        const inviteResponse = new Promise<boolean>(resolve => { resolveInvite = resolve; });
        let resolved = false;
        let timeout: NodeJS.Timeout | null = null;
        let unregisterSession = () => {};
        const finishInvite = (accepted: boolean) => {
            if (resolved) return;
            resolved = true;
            if (timeout) clearTimeout(timeout);
            unregisterSession();
            resolveInvite(accepted);
        };
        unregisterSession = registerButtonSession(inviteId, async response => {
            if (response.user.id !== opponent.id) {
                await response.reply({content: lang.translate(this.parentName, 'PLAY_NOT_INVITED', [opponent.username]), flags: [MessageFlags.Ephemeral]});
                return;
            }
            await response.deferUpdate();
            if (response.customId === `${prefix}decline`) {
                await interaction.editReply({embeds: [new EmbedBuilder().setColor(Colors.Orange).setTitle(lang.translate(this.parentName, 'PLAY_INVITE_TITLE')).setDescription(lang.translate(this.parentName, 'PLAY_INVITE_DECLINED', [opponent.username]))], components: []});
                finishInvite(false);
                return;
            }
            finishInvite(true);
        });
        await interaction.editReply({
            embeds: [new EmbedBuilder().setColor(Colors.Blurple).setTitle(lang.translate(this.parentName, 'PLAY_INVITE_TITLE')).setDescription(lang.translate(this.parentName, 'PLAY_INVITE_DESCRIPTION', [interaction.user.username, `<@${opponent.id}>`]))],
            components: [row],
            allowedMentions: {users: [opponent.id]},
        });
        timeout = setTimeout(async () => {
            await interaction.editReply({embeds: [new EmbedBuilder().setColor(Colors.Orange).setTitle(lang.translate(this.parentName, 'PLAY_INVITE_TITLE')).setDescription(lang.translate(this.parentName, 'PLAY_INVITE_EXPIRED'))], components: []});
            finishInvite(false);
        }, invitationTimeout);
        return inviteResponse;
    }

    private makeBotMove(state: GameState): void
    {
        const emptyCells = state.board.flatMap((mark, index) => mark === null ? [index] : []);
        if (emptyCells.length === 0) return;

        let preferredCells: number[] = [];
        if (state.botDifficulty === 'medium') preferredCells = this.winningMoves(state.board, 'X');
        if (state.botDifficulty === 'hard') {
            preferredCells = this.winningMoves(state.board, 'O');
            if (preferredCells.length === 0) preferredCells = this.winningMoves(state.board, 'X');
        }
        const choices = preferredCells.length ? preferredCells : emptyCells;
        const cell = choices[Math.floor(Math.random() * choices.length)];
        state.board[cell] = 'O';
        this.updateOutcome(state, 1);
        if (state.status === 'playing') state.currentPlayer = 0;
    }

    private winningMoves(board: ticTacToeMark[], mark: Exclude<ticTacToeMark, null>): number[]
    {
        return board.flatMap((cell, index) => {
            if (cell !== null) return [];
            const candidate = [...board];
            candidate[index] = mark;
            return this.hasWon(candidate, mark) ? [index] : [];
        });
    }

    private updateOutcome(state: GameState, playerIndex: number): void
    {
        const mark = playerIndex === 0 ? 'X' : 'O';
        if (this.hasWon(state.board, mark)) {
            state.status = 'won';
            state.winnerId = state.players[playerIndex].id;
        } else if (state.board.every(cell => cell !== null)) {
            state.status = 'draw';
            state.winnerId = null;
        }
    }

    private hasWon(board: ticTacToeMark[], mark: Exclude<ticTacToeMark, null>): boolean
    {
        return winningLines.some(line => line.every(cell => board[cell] === mark));
    }

    private buildBoard(state: GameState, ended = false): ActionRowBuilder<ButtonBuilder>[]
    {
        return [0, 1, 2].map(rowIndex => {
            const row = new ActionRowBuilder<ButtonBuilder>();
            for (let column = 0; column < 3; column++) {
                const cell = rowIndex * 3 + column;
                const mark = state.board[cell];
                const button = new ButtonBuilder()
                    .setCustomId(`tictactoe:${state.id}:${cell}`)
                    .setLabel(mark ?? String(cell + 1))
                    .setStyle(mark === 'X' ? ButtonStyle.Primary : mark === 'O' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                    .setDisabled(ended || state.status !== 'playing' || mark !== null);
                row.addComponents(button);
            }
            return row;
        });
    }

    private renderEmbed(state: GameState, saveFailed = false): EmbedBuilder
    {
        const againstBot = state.botDifficulty !== null;
        let description: string;
        let color: number = Colors.Blurple;
        if (state.status === 'won') {
            const winner = state.players.find(player => player.id === state.winnerId);
            description = lang.translate(this.parentName, 'PLAY_WIN', [winner?.username ?? '']);
            color = state.winnerId === state.players[0].id ? Colors.Green : Colors.Red;
        } else if (state.status === 'draw') {
            description = lang.translate(this.parentName, 'PLAY_DRAW');
            color = Colors.Orange;
        } else if (state.status === 'timeout') {
            description = lang.translate(this.parentName, 'PLAY_TIMEOUT');
            color = Colors.Orange;
        } else {
            const currentPlayer = state.players[state.currentPlayer];
            const mark = state.currentPlayer === 0 ? 'X' : 'O';
            description = lang.translate(this.parentName, 'PLAY_TURN', [currentPlayer.username, mark]);
        }

        const title = againstBot
            ? lang.translate(this.parentName, 'PLAY_TITLE_BOT', [lang.translate(this.parentName, `DIFFICULTY_${state.botDifficulty?.toUpperCase()}`)])
            : lang.translate(this.parentName, 'PLAY_TITLE');
        const embed = new EmbedBuilder().setColor(color).setTitle(title).setDescription(description)
            .addFields(
                {name: 'X', value: state.players[0].username, inline: true},
                {name: 'O', value: againstBot ? lang.translate(this.parentName, 'PLAY_BOT_NAME') : state.players[1].username, inline: true},
            );
        if (saveFailed) embed.setFooter({text: lang.translate(this.parentName, 'PLAY_SAVE_FAILED')});
        return embed;
    }
}
