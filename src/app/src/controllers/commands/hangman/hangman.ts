/*
 * Copyright (C) 2025 Luis Satsuma
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import appCommandBase from '#includes/commands/appCommandBase.ts';
import lang from '#includes/lang.ts';
import {SlashCommandBuilder} from 'discord.js';

export default class hangman extends appCommandBase
{
    name = 'hangman';
    hasSubcommands = true;

    async build()
    {
        this.builded = new SlashCommandBuilder()
            .setName(lang.translate(this.name, 'CMD_HANGMAN_NAME'))
            .setDescription(lang.translate(this.name, 'CMD_HANGMAN_DESCRIPTION'));

        return super.build();
    }
}
