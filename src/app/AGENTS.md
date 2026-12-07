<!--
Copyright (c) 2025 Luis Satsuma

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
-->

# Bot application guidance

This guide applies to the Discord bot and scheduler in `src/app/`. The repository root `AGENTS.md` provides cross-system architecture, shared database conventions, licenses, and release guidance. Use this file for bot-specific ownership and implementation rules.

## Runtime architecture

- `src/run.ts` starts the main Discord bot process through `entryPointApp`; `src/runScheduler.ts` starts the separate scheduler process through `entryPointScheduler`. They share the Discord client base, PostgreSQL, Redis, locale loading, and logging, but have different responsibilities and process metadata.
- `entryPoint.ts` initializes the Discord client, database connection, locale files, heartbeat, and process status. `entryPointApp.ts` loads commands and interaction event handlers, reconciles guild membership, and registers guild-specific slash commands. `entryPointScheduler.ts` loads top-level scheduled tasks and Redis watchers.
- Scheduled task modules live directly in `src/controllers/schedulers/`. Redis listener modules live in `src/controllers/schedulers/redisWatch/`. A watcher subscribes through `redisWatchBase`; keep subscriptions in the scheduler unless a listener must act on app-only state, such as refreshing slash-command registration after a locale change.
- `includes/cache/redis_cache.ts` owns Redis connections, caching, subscriptions, reconnect behavior, and Redis query/event handling. Do not create another Redis client or bypass this shared implementation.
- `processRunning` stores process metadata at `ds-bot:app:info` for the app and `ds-bot:scheduler:info` for the scheduler. Refresh the records using `DISCORD_BOT_HEARTBEAT` with a 600-second Redis TTL; do not restore PID JSON files. The dashboard reads these records from the same Redis database.
- Keep app and scheduler work separate. Do not move Discord command registration, interaction handlers, or app-only state into the scheduler. Do not put scheduled tasks or independent Redis watchers into the main app merely for convenience.

## Command and interaction layout

Commands are grouped under `src/controllers/commands/<command>/`:

```text
<command>/<command>.ts
<command>/buttons/<action>.ts
<command>/modals/<action>.ts
<command>/subs/<subcommand>/<subcommand>.ts
<command>/subs/<subcommand>/buttons/<action>.ts
<command>/subs/<subcommand>/modals/<action>.ts
```

The root command loader discovers each subcommand directory and imports its matching `<subcommand>.ts` file. Modal and button action folders can each contain multiple `.ts` handlers. Modal action names and button IDs must be unique within a command because handlers are collected into command-wide registries.

- Root commands extend `appCommandBase`; subcommands extend `appSubCommandBase`. Modal actions extend `appModalBase`; button actions extend `appButtonBase`. Keep shared interaction construction and dispatch in these abstractions instead of copying framework logic into each feature.
- `entryPointApp` loads modal and button actions for every supported locale. `modalInteractionCreate` resolves modal submissions by the custom ID prefix before `:`. `buttonInteractionCreate` routes every button by the prefix before `:` matching the handler's `buttonID`.
- Include dynamic state identifiers and action names after the button ID, for example `<buttonID>:<session-id>:<action>`. Validate the full custom ID and authorize the interacting user inside the handler or stateful session callback.
- Stateful games still route button interactions through the global dispatcher. Use a scoped session handler for in-memory game state and ensure completion, timeout, and failure unregister the session.
- Chat input commands are deferred before `execute()` by default. A command that opens a modal must set `deferBeforeExecute = false`; Discord requires `showModal()` to be the initial interaction response. Set `deferEphemeral = true` only when the response should always be private.
- Keep button/modal responses consistent with the interaction's acknowledgment state. Do not defer a modal launcher, and do not send a second initial response after replying or deferring.
- Keep slash-command schemas, permissions, handler behavior, and locale strings aligned. Update both `en-US` and `pt-BR` whenever user-visible command names, descriptions, options, or responses change.

User-facing command guides are individual Markdown topics under `src/dashboard/frontend/src/content/userCommands/`. Update the relevant topic when changing command behavior. Read `docs/wiki/Superadministrator-Adding-Commands.md` for command and handler examples.

## Database models and transactions

Bot database models are in `src/models/`; they are TypeScript models, not Laravel Eloquent models. PostgreSQL access and query logging are handled by `includes/database/database_pg.ts`.

- Use one model per database table. A model owns its field allowlist, validation metadata, and table-specific operations. For another table's data, call that table's model rather than copying definitions or changing the current model's table.
- Extend `models/base.ts`. Use `select()` for reads and `save()` for inserts or updates. `save()` checks primary keys to choose a write operation; use `{forceInsert: true}` when inserting a caller-supplied primary key. Do not add generic `insert()`, `update()`, `updateWhere()`, or `onConflict` alternatives.
- Use `bind()` with `select()` filters. The base query path clears bind state; do not call `resetBind()` manually. Never interpolate untrusted values into SQL.
- Use the model's `query()` path only for SQL that generic helpers cannot express cleanly, such as specialized aggregates or multi-table workflows. Keep specialized table behavior in the model that owns it.
- Use `beginTransaction()`, `commit()`, and `rollBack()` for multi-query writes owned by the same model instance. Transaction clients and SQL logging are managed by `database_pg.ts`. A transaction on one model does not automatically include queries issued by a different model instance.
- A database lock is useful only when the locked read and dependent writes use the same active transaction client. Avoid broad locks and design composite-unique-key workflows with concurrent inserts in mind.
- Preserve the model method's established return convention (`false`, `null`, or a record) and keep domain operations focused.

The dashboard backend owns migrations and Laravel models for shared schema. Coordinate bot model changes with Laravel migrations and dashboard consumers; do not alter an already-applied migration to represent a new deployed schema change.

## Feature data ownership

- Bot features include birthdays; Trivia and rankings; Jankenpon; Hangman; Tic-Tac-Toe; Blackjack; jokes; memes; pickup lines; and administrator-only `/pinguser`. Also account for scheduled birthday announcements, welcome and voice-state messages, message auto-moderation, and Reddit-backed meme selection when changing shared event or settings behavior.
- `game_rankings` is the authoritative server-wide score total. Route score awards and wager changes through `models/game_rankings.ts`, including Trivia, Hangman, Jankenpon, Tic-Tac-Toe, and Blackjack.
- `/ranking` shows the top 10 and a member's current position/points when outside the top 10. Trivia and Hangman retain their current scoring; Jankenpon awards 10 for a win, subtracts 5 for a loss, and awards 0 for a draw. Tic-Tac-Toe awards difficulty times 5 for a human win against the bot; member matches award 30 to the winner and subtract 10 from the loser.
- Blackjack wagers 100, 250, or 500 points. A normal win pays 2 times the wager, a natural pays 2.5 times, a push returns the wager, and a loss, bust, or timeout forfeits it. Keep all these changes in the authoritative ranking model.
- Trivia retains its enabled-category selection, per-member daily limit, and active-question guard. Questions may repeat for the same member; do not restore an answered-question exclusion without a product change.
- Community Court is a public community game. Verdicts do not apply moderation punishments. Keep case, participant, evidence, and vote persistence in the table-specific models and respect the configured voting scheduler.
- Per-server settings are stored in `server_config`. Use the existing server/settings model and preserve cache invalidation or Redis update events when a changed setting affects running behavior.
- Twitch EventSub payloads are published by Laravel and consumed by the scheduler Redis watcher. Keep the channel name, JSON payload shape, notification mention policy, and consumer synchronized across the backend and bot.

## Runtime and validation practices

- The bot runs with Node's built-in TypeScript type stripping. Use erasable TypeScript syntax at runtime: avoid parameter properties, enums, namespaces, and syntax that requires a transform. Declare class fields and assign them in constructors explicitly.
- Keep locale JSON valid and use the established locale loader. Avoid hardcoding translated user-facing command text; system log messages may be plain English.
- Keep credentials in `.env`; never check in real secrets or deployment-specific paths. Do not add dependencies or generated artifacts when source changes suffice.
- Run `npm run build` from `src/app/` to type-check. Run `npm test` when requested or when the change requires relevant test verification. The app and scheduler have separate start scripts; do not confuse a successful TypeScript build with runtime integration verification.
- When changing a Redis event, verify both publisher and consumer contracts. When changing a command, verify command discovery and per-locale command construction as well as its handler registration.
