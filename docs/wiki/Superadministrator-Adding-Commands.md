# Adding Commands

This guide is for developers extending DBIKE BOT. For an overview of its structure, see [Architecture](Superadministrator-Architecture).

Commands are discovered automatically from `src/app/src/controllers/commands/`. Follow the folder and class conventions so the loader can import and dispatch the command.

## Add a simple slash command

Create a directory and a file with the same name:

```text
src/app/src/controllers/commands/hello/hello.ts
```

Use the base command class, build the slash command, and implement its handler:

```ts
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import lang from '#includes/lang.ts';
import appCommandBase from '#includes/commands/appCommandBase.ts';

export default class hello extends appCommandBase
{
    name = 'hello';

    async build()
    {
        this.builded = new SlashCommandBuilder()
            .setName(lang.translate(this.name, 'CMD_HELLO_NAME'))
            .setDescription(lang.translate(this.name, 'CMD_HELLO_DESCRIPTION'));

        return super.build();
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        await interaction.reply(lang.translate(this.name, 'CMD_HELLO_SUCCESS'));
        return true;
    }
}
```

The default export must be a class: the loader constructs it with the bot instance, calls `init()`, then calls `build()`. The class name, its `name` value, and the directory/file name should all match.

## Add a command with subcommands

Create a root command and set `hasSubcommands` to `true`:

```text
src/app/src/controllers/commands/greetings/greetings.ts
src/app/src/controllers/commands/greetings/subs/hello/hello.ts
```

Root command:

```ts
import { SlashCommandBuilder } from 'discord.js';
import lang from '#includes/lang.ts';
import appCommandBase from '#includes/commands/appCommandBase.ts';

export default class greetings extends appCommandBase
{
    name = 'greetings';
    hasSubcommands = true;

    async build()
    {
        this.builded = new SlashCommandBuilder()
            .setName(lang.translate(this.name, 'CMD_GREETINGS_NAME'))
            .setDescription(lang.translate(this.name, 'CMD_GREETINGS_DESCRIPTION'));

        return super.build();
    }
}
```

Subcommand:

```ts
import { ChatInputCommandInteraction, SlashCommandSubcommandBuilder } from 'discord.js';
import lang from '#includes/lang.ts';
import appSubCommandBase from '#includes/commands/appSubCommandBase.ts';

export default class greetings_hello extends appSubCommandBase
{
    parentName = 'greetings';
    name = 'hello';

    build()
    {
        this.builded = new SlashCommandSubcommandBuilder()
            .setName(lang.translate(this.parentName, 'SUBCMD_HELLO_NAME'))
            .setDescription(lang.translate(this.parentName, 'SUBCMD_HELLO_DESCRIPTION'));

        return this;
    }

    async execute(interaction: ChatInputCommandInteraction)
    {
        await interaction.reply(lang.translate(this.parentName, 'SUBCMD_HELLO_SUCCESS'));
        return true;
    }
}
```

The subcommand directory and file must use the same name. The class's `parentName` must match the root command's `name`. Add any Discord options to the builder and read them from `interaction.options` in `execute()`.

## Add translations

Create a JSON file named after the command's internal name in each locale directory used by the bot. For example, `src/app/src/locales/pt-BR/greetings.json`:

```json
{
  "CMD_GREETINGS_NAME": "saudacoes",
  "CMD_GREETINGS_DESCRIPTION": "Comandos de saudação",
  "SUBCMD_HELLO_NAME": "ola",
  "SUBCMD_HELLO_DESCRIPTION": "Responde com uma saudação",
  "SUBCMD_HELLO_SUCCESS": "Olá!"
}
```

For a simple command, use the `CMD_HELLO_*` keys shown in its example. For a command with subcommands, root keys use `CMD_<COMMAND>_*` and subcommand keys use `SUBCMD_<SUBCOMMAND>_*`. Keep slash-command names valid according to Discord's naming rules and consistent across the configured locales.

## Register and verify

1. From `src/app/`, run `npm run build` to type-check the bot.
2. Set `DISCORD_BOT_SEND_COMMANDS_API=true` in `.env` to have the bot register commands per guild using that server's configured locale. The bot refreshes guild commands when the locale changes and registers them when it joins a server.
3. Restart the bot and check startup logs for command-loading errors.
4. Test the command in Discord servers configured for each supported locale.

When `DISCORD_BOT_SEND_COMMANDS_API` is false, updated definitions must be registered per guild through your deployment process; global command registration is not used.

## Add modal actions

Put command-level modal actions in `src/app/src/controllers/commands/<command>/modals/<action>.ts`. Put a subcommand's modal actions in `src/app/src/controllers/commands/<command>/subs/<subcommand>/modals/<action>.ts`. Each folder can contain multiple action files. The command loader discovers modal actions in both locations and registers them for the generic `modalInteractionCreate` dispatcher. Modal action names must be unique within a command.

Extend `appModalBase` from `#includes/commands/appModalBase.ts`, set `parentName` and `name`, and implement `build()` to configure the modal components and `execute()` to process its submission. `appModalBase` creates the modal ID from the parent command and action name. The owning command or subcommand can get a loaded action with `this.main.getCommandModal(interaction.commandName, '<action>')`, then show its `builded` modal. A modal launcher must set `deferBeforeExecute = false` so `showModal()` is the interaction's initial response.

## Add button actions

Put command-level button actions in `src/app/src/controllers/commands/<command>/buttons/<action>.ts`. Put subcommand-owned actions in `src/app/src/controllers/commands/<command>/subs/<subcommand>/buttons/<action>.ts`. Each folder can contain multiple action files. Extend `appButtonBase` from `#includes/commands/appButtonBase.ts`, set `parentName`, `name`, and a unique `buttonID`, then implement `execute(interaction)`.

All button interactions pass through `buttonInteractionCreate`, which dispatches by the portion of the button custom ID before the first colon. Set button custom IDs in the form `<buttonID>:<session-or-record-id>:<action>` when additional routing data is needed. The dispatcher invokes the action's `execute()` method; stateful game buttons can forward to a registered session handler. Button IDs must be unique within their command.
