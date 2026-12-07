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

import lang from '#includes/lang.ts';
import type entryPointApp from '#src/entryPointApp.ts';
import { ModalBuilder, type ModalSubmitInteraction } from 'discord.js';
import type appModalInterface from '#interfaces/appModalInterface.ts';

export default class appModalBase implements appModalInterface
{
    main: entryPointApp;
    builded: ModalBuilder | null = null;
    name: string = '';
    parentName: string = '';
    modalID: string = '';
    cooldown = 0;
    inactive = false;
    subcommands: any[] = [];

    constructor(main: entryPointApp)
    {
        this.main = main;
        return this;
    }

    init(): this
    {
        this.modalID = `modal_${this.parentName}_${this.name}`;

        return this.buildComponents();
    }

    buildComponents(): this
    {
        this.builded = new ModalBuilder()
            .setCustomId(this.modalID)
            .setTitle(lang.translate(this.parentName, `MODAL_${this.name.toUpperCase()}_DESCRIPTION`));
        return this;
    }

    async build(): Promise<this>
    {
        return this;
    }

    async execute(_interaction: ModalSubmitInteraction): Promise<any>
    {
        return true;
    }
}
