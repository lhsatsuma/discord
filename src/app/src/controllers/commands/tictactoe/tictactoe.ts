import appCommandBase from '#includes/commands/appCommandBase.ts';
import lang from '#includes/lang.ts';
import {SlashCommandBuilder} from 'discord.js';

export default class tictactoe extends appCommandBase
{
    name = 'tictactoe';
    hasSubcommands = true;

    async build()
    {
        this.builded = new SlashCommandBuilder()
            .setName(lang.translate(this.name, 'CMD_TICTACTOE_NAME'))
            .setDescription(lang.translate(this.name, 'CMD_TICTACTOE_DESCRIPTION'));

        return super.build();
    }
}
