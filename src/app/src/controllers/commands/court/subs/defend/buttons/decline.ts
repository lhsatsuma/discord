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

import {MessageFlags, type ButtonInteraction} from 'discord.js';
import appButtonBase from '#includes/commands/appButtonBase.ts';
import lang from '#includes/lang.ts';
import {dispatchButtonSession} from '#includes/buttonSessions.ts';

export default class courtDeclineButton extends appButtonBase
{
    parentName = 'court';
    name = 'decline';
    buttonID = 'court-defend';

    async execute(interaction: ButtonInteraction): Promise<boolean>
    {
        const [, sessionId] = interaction.customId.split(':');
        if (!sessionId || !await dispatchButtonSession(sessionId, interaction)) {
            await interaction.reply({content: lang.translate(this.parentName, 'DEFEND_DECLINE_CONFIRM_EXPIRED'), flags: [MessageFlags.Ephemeral]});
        }
        return true;
    }
}
