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

# Repository architecture

DBIKE BOT is a Discord community bot with a web dashboard. The repository contains three separately built and deployed applications that share PostgreSQL and Redis:

- `src/app/` - Node.js and TypeScript Discord bot plus a separate scheduler process.
- `src/dashboard/backend/` - Laravel JSON API for Discord OAuth, dashboard authorization, settings, and Twitch EventSub.
- `src/dashboard/frontend/` - React and Vite dashboard served as a static frontend.
- `docs/wiki/` - user, administrator, installation, and system documentation.

The bot, dashboard API, and dashboard frontend have independent version numbers and deployment artifacts. Read `src/app/package.json`, `src/dashboard/backend/composer.json`, and `src/dashboard/frontend/package.json` for their versions; do not assume they always share a version.

Avoid duplicating implementation logic. When behavior or data handling is reused, extract it into an appropriately scoped utility/library, interface, model, service, or controller and call that shared implementation from each relevant feature. Keep shared code within compatible runtime/language boundaries; for cross-application behavior, share stable API/data contracts and keep each layer's implementation reusable within that layer.

## Feature map

Use this section to find the owning layer before making a cross-project change. The detailed user-facing behavior belongs in the dashboard guides and command documentation, not duplicated here.

### Bot capabilities

- Member commands: birthdays; trivia and rankings; Jankenpon; Hangman; Tic-Tac-Toe; Blackjack; jokes; memes; pickup lines; and administrator-only `/pinguser`.
- Community Court: public cases, arguments and responses, evidence, voting, reports, status/history, and permitted cancellation or early closure. Court verdicts are community activity only and never trigger moderation punishments. Its scheduler closes trials when their configured voting period ends.
- Scheduled birthday announcements and configured welcome and voice-state messages.
- Configurable message auto-moderation, including ban or timeout and cleanup behavior; Reddit-backed meme selection; Twitch live-stream announcements from EventSub events.
- English (`en-US`) and Brazilian Portuguese (`pt-BR`) command and message strings.
- A server-wide `/ranking` command combines points from Trivia, Hangman, Jankenpon, and Tic-Tac-Toe. It shows the top 10 and a member's position and points when outside the top 10. Trivia and Hangman keep their existing scoring; Jankenpon awards 10 for a win, subtracts 5 for a loss, and awards 0 for a draw. Tic-Tac-Toe awards difficulty × 5 for a human win against the bot; member matches award 30 to the winner and subtract 10 from the loser. Update the shared totals through `src/app/src/models/game_rankings.ts` whenever changing game score awards.
- Blackjack uses the same server-wide ranking points. `/blackjack play` wagers 100, 250, or 500 points; a regular win pays 2×, a natural pays 2.5×, a push returns the wager, and a loss, bust, or timeout forfeits it. Keep wagers and payouts routed through `src/app/src/models/game_rankings.ts` so the leaderboard remains authoritative.
- Trivia questions are selected randomly from the enabled categories and may repeat for a member. Keep the per-member daily limit and active-question guard; do not reintroduce an answered-question exclusion unless the product behavior changes.

Slash command modules are in `src/app/src/controllers/commands/`. User command guidance is under `src/dashboard/frontend/src/content/userCommands/` and rendered by the User Guide. Update both locales and the relevant guide when command behavior changes.

### Dashboard capabilities

- Discord OAuth sign-in, server selection, and per-request server permission checks.
- Per-server controls for locale, auto-moderation and channel rules, birthdays, memes, voice messages, welcome messages, trivia, Twitch alerts, and Community Court.
- Shared trivia/game content library, Hangman word content, administrator submissions, and superadmin review and approval workflows.
- Superadmin process status, app/scheduler logs, and shared content review tools.
- Public landing, User Guide, Administrator Guide, terms, and privacy pages.
- The public landing page shows bot status and version plus game category, Trivia question, and Hangman word totals for `en-US` and `pt-BR`. Totals include pending content and are returned from `/api/public-config`; cache the content totals in the Laravel Redis cache for five minutes to avoid repeated aggregate queries. If Redis is unavailable, leave game content totals unavailable rather than querying the database on every public request.

The dashboard is split across Laravel API controllers and services, React pages/components, and bot consumers of shared settings/events. Settings live in PostgreSQL `server_config`; when a setting affects running bot behavior, preserve cache invalidation or its Redis update event as appropriate.

## Runtime overview

### Discord bot and scheduler

`src/app/src/run.ts` starts the main bot process. It creates `entryPointApp`, which extends the shared Discord client in `entryPoint.ts`. The shared base initializes Discord, PostgreSQL, locale loading, logging, and process heartbeat metadata. `entryPointApp.ts` loads command modules, modals, and event handlers from `src/controllers/`, synchronizes joined guilds into the `servers` table, and registers guild-specific slash commands when enabled.

`src/app/src/runScheduler.ts` starts a separate process using `entryPointScheduler.ts`. Scheduler modules live in `src/app/src/controllers/schedulers/`; each module provides its schedule and can opt out with `active = false`. Run the bot and scheduler as separate long-running Node processes.

The app package declares `build`, `test`, `app`, and `scheduler` scripts. The bot uses Node's built-in TypeScript type stripping at runtime, so runtime TS must stay erasable as described below. Consult `docs/wiki/Installation.md` for environment variables, process setup, and production deployment. Never check in real `.env` files or credentials.

Command modules are grouped by command under `src/app/src/controllers/commands/<name>/`. The main module is `<name>.ts`; optional subcommands live under `subs/`. Shared command, subcommand, and modal behavior is in `src/app/src/includes/commands/`. Events and modals are discovered from their corresponding controller directories. Locale strings are JSON files under `src/app/src/locales/<locale>/`.

The bot runs TypeScript using Node's built-in type stripping. Keep runtime source to erasable TypeScript syntax: do not use parameter properties, enums, namespaces, or other syntax that requires a TypeScript transform. Declare class properties and assign them in the constructor explicitly.

`CommandInteractionCreate` defers chat input commands before calling `execute()` so Discord receives an acknowledgement while long-running work continues. Ordinary replies edit the deferred response. Discord fixes visibility when deferring, so set `deferEphemeral = true` when a command's response is consistently private; an explicitly ephemeral reply after a public defer is sent as a follow-up. Commands that open a modal must set `deferBeforeExecute = false`, because `showModal()` must be the interaction's initial response and cannot follow a defer. Keep this exception limited to modal launchers. The handler tracks whether a response was sent and only sends a generic error when execution fails before responding.

### Discord bot models

Use one bot model per database table. Each model owns that table's field definitions, validation metadata, and table-specific queries. Cross-table workflows should call the relevant models instead of copying their field definitions or issuing their queries from another model.

Every bot model extends `src/app/src/models/base.ts`. Use `select()` for model reads and `save()` for inserts and updates. Do not add or call generic `insert()`, `update()`, or `updateWhere()` methods: `save()` checks the model's primary key and chooses the write operation. A missing primary key inserts and generates a UUID when the table defines a UUID primary key; a present primary key updates that row. If a new row has a caller-supplied primary key, pass `{forceInsert: true}` so `save()` does not mistake it for an existing row. Use the optional `where` guard only for conditional updates such as status transitions, and include only trusted SQL fragments with values passed separately. Do not add a generic `onConflict` option; for a table-specific composite-key upsert, look up the existing row through that table's model and call `save()` with its primary key. Account for concurrent inserts when the table has a unique composite key.

Use the base model's parameterized query path instead of calling the PostgreSQL pool directly for ordinary CRUD. Bind values with `bind()` when building a `select()` filter; the base query path clears bind state automatically, so callers should not call `resetBind()`. Never interpolate user-provided values into SQL. Only interpolate trusted SQL identifiers or fixed clauses. Keep field definitions as allowlists for the columns a model can write. Use `query()` for specialized aggregate, locking, or multi-table SQL that cannot be expressed cleanly through the generic helpers, and keep that SQL inside the model that owns the query's table behavior.

Do not switch a model's table to perform CRUD for another table. Use the other table's model so its field definitions, validation, and query behavior stay together.

Transactions are scoped to the model instance that starts them. Use `beginTransaction()`, `commit()`, and `rollBack()` around multi-query writes owned by that model. `database_pg.ts` owns transaction clients and routes transaction statements and ordinary statements through its `query()` method so SQL logging and slow-query reporting remain consistent. The base model keeps only the transaction ID needed to route its queries. Queries issued by another model use its own transaction context or the pool and are not covered by the first model's transaction. Do not assume that starting a transaction on one model makes another model's writes atomic with it; design and review cross-table workflows with this boundary in mind. A `FOR UPDATE` lock is useful only when the locked read and the dependent writes run on the same active transaction connection.

Use the table-specific model for related reads and writes even when a feature method is orchestrated by another model. Keep public model methods focused on domain operations and preserve their established return conventions (`false`, `null`, or a record) for callers.

Bot commands are localized under `src/app/src/locales/<locale>/`. Add or update command and option strings in every supported locale, including `en-US` and `pt-BR`, when changing slash commands.

### Dashboard API

The Laravel application in `src/dashboard/backend/` exposes JSON routes declared in `routes/api.php`; it is not the React page server. `DashboardAuthController` starts and exchanges Discord OAuth, issues dashboard JWT sessions, and exposes public configuration. `DashboardJwtMiddleware` authenticates bearer tokens. `AdminConfigController` verifies that a signed-in Discord user can manage a requested guild before returning or saving its settings. Superadmin-only operations are implemented in `SuperadminController` and related content controllers.

Backend business logic is split between `app/Http/Controllers`, `app/Services`, `app/Lib`, and Laravel models in `app/Models`. Backend guidance in `src/dashboard/backend/AGENTS.md` also applies when editing that subtree.

The API uses Discord OAuth and bearer JWT dashboard sessions. Keep callback URLs, frontend origin, trusted proxy configuration, Discord credentials, database credentials, Redis configuration, and optional superadmin/bot paths in the backend environment. The public Twitch webhook is a special unauthenticated route: validate EventSub signatures and message types, handle verification challenges, prevent duplicate delivery, and keep the backend Redis event payload in sync with the bot consumer. See `README.md` and `docs/wiki/Installation.md` for Twitch setup and production topology.


### Dashboard migrations

Every application table must include the shared audit columns:

```php
$table->uuid('id')->primary();
$table->timestamp('created_at')->default(DB::raw('CURRENT_TIMESTAMP'));
$table->timestamp('updated_at')->default(DB::raw('CURRENT_TIMESTAMP'));
$table->string('created_by')->default('SYSTEM');
```

When a table requires both a guild and a member, use the shared member key and foreign key:

```php
$table->string('server');
$table->string('user_id');
$table->foreign(['server', 'user_id'])->references(['server', 'user_id'])->on('server_members');
```

When a table requires a guild but not a member, use the shared server foreign key:

```php
$table->string('server');
$table->foreign('server')->references('id')->on('servers');
```

Give unique constraints and indexes explicit, stable names where the schema needs them. Keep migration `up()` behavior strict: fail when its expected starting schema is missing rather than silently skipping part of the migration. Add a new migration for schema changes that have already shipped; do not rewrite an applied migration to change a deployed database's history. Make `down()` reverse the specific schema change in the matching migration order.

The backend owns migrations and Laravel models; bot database access remains in the corresponding TypeScript table models. New shared feature tables must coordinate the Laravel schema, bot model, and any affected seeders. Apply new migrations during deployment and document any required operator steps.


### Dashboard server config

All per-server settings belong in `server_config`, not as feature-specific columns on `servers` or in parallel configuration tables. Read and write settings through the existing backend configuration models/services and keep the bot cache invalidation or Redis update event in sync when a setting affects bot behavior.

For shared feature table conventions, see `src/dashboard/backend/database/migrations/2026_12_02_000001_create_community_court_tables.php`.

### Dashboard frontend

The React application is in `src/dashboard/frontend/src/`. `router.ts` owns browser paths and route resolution; `App.tsx` owns session state, API loading, and page selection. Reusable shell/navigation is in `components/DashboardTemplate.tsx`; screens are in `pages/`. API requests go through `lib/api.ts` to the Laravel `/api` endpoints. Public invite links and public status/count data come from `lib/publicConfig.ts`.

Public pages include `/`, `/user-guide`, `/administrator-guide`, and the legal pages. Signed-in dashboard pages use `/dashboard/...`. When changing a frontend route, update `router.ts` and the navigation or links that point to it. Browser routes and backend `/api` endpoint paths are separate namespaces; do not rename one as if it were the other.

The public landing page receives server count, bot status/version, and per-locale game content totals through `lib/publicConfig.ts` and the public `/api/public-config` endpoint. Keep the response shape and frontend types in sync. The backend reads the bot version from `pids/app.json`; content totals use the `dashboard:public:game-content-stats:v1` Redis cache key with a five-minute TTL.

User Guide topics are individual Markdown files under `src/dashboard/frontend/src/content/userCommands/`, one per sidebar topic. `pages/UserGuidePage.tsx` maps those imports to sidebar groups and hash IDs, and displays only the selected topic. Keep each file scoped to its own topic; when adding or renaming a topic, update the import, group entry, ID, and label together. Markdown topic files start with the repository MIT notice in an HTML comment; `lib/renderMarkdown.tsx` strips that leading notice before rendering. Preserve the sidebar hash navigation and ensure IDs match the topic links.

The frontend package declares `build`, `lint`, `dev`, and `preview` scripts. The production frontend is the static Vite `dist/` output; Laravel is a separate API and must not be treated as the frontend page server. For backend route changes, update API callers and types as needed; for browser route changes, update `router.ts`, `App.tsx`, and navigation or links.

## Shared data and event flows

- PostgreSQL is shared by the bot and dashboard backend. The bot's models in `src/app/src/models/` issue SQL through `includes/database/database_pg.ts`; they are not Laravel Eloquent models. Laravel migrations and models manage dashboard tables and shared records. Coordinate schema changes across both applications.
- `game_rankings` is the consolidated per-server point total table. Its Laravel migration is in `src/dashboard/backend/database/migrations/`; its bot model is `src/app/src/models/game_rankings.ts`. The migration seeds totals from answered Trivia and Hangman records, and all new score changes must update this table so `/ranking` stays current.
- The `servers` table tracks guilds where the bot is active. The bot reconciles its Discord guild cache at startup. The dashboard also checks the signed-in user's Discord guilds and permissions before allowing server settings access.
- Redis is used for bot caching and cross-process events. `includes/cache/redis_cache.ts` owns the bot Redis client, cache fallback behavior, and pub/sub subscriptions. The Twitch webhook publishes `discord-bot:twitch-stream-online`; the bot subscribes and announces live streams. `discord-bot:server-locale-updated` prompts the bot to refresh guild slash commands after a locale change.
- Twitch EventSub registration and webhook verification are in the Laravel backend (`TwitchEventSub` and `TwitchWebhookController`). Keep webhook delivery, Redis event shape, and the bot announcement consumer in sync when changing this flow.
- Dashboard OAuth is performed with Discord in the backend. The frontend exchanges the callback code, stores the returned dashboard JWT, and sends it as a bearer token. The JWT contains dashboard identity/session data; guild permissions must still be verified by backend services for protected operations.

## Change guidance

- **New-file license requirement:** Start every new first-party text/source file with the full MIT License notice from the repository's `LICENSE`, in a comment syntax valid for that file type. For PHP, keep `<?php` as the first bytes and put the notice immediately after it. For HTML or Blade templates, use an HTML or Blade comment without moving required document declarations. JSON cannot contain comments; set its supported `license` metadata where applicable rather than making the JSON invalid. Do not add source-file headers to binary assets.
- For a feature that spans UI, API, and bot behavior, inspect all three layers before changing contracts. Keep API request and response shapes consistent between Laravel controllers and frontend API callers.
- Validate dashboard input in Laravel and verify the signed-in user's permission to manage the requested guild on every protected server endpoint. Never trust a guild ID or role supplied by the frontend as proof of authorization.
- When adding a bot interaction, keep its slash command schema, interaction handlers, permissions, and locale strings aligned. Use Discord mentions and `allowedMentions` deliberately so user-visible pings match the intended behavior.
- Keep credentials and deployment-specific paths in environment configuration. Use the relevant `.env.example` files and installation guide; never add real secrets to source or documentation.
- Follow the local conventions of each project. Bot dependencies and scripts are in `src/app/package.json`; PHP dependencies and scripts are in `src/dashboard/backend/composer.json`; frontend dependencies and scripts are in `src/dashboard/frontend/package.json`.
- Use the package's declared build and lint scripts when they help validate a change. Run test scripts when requested. Do not add dependencies or generated/minified artifacts when a source change is sufficient.
- Read `docs/wiki/Installation.md` for local setup, deployment topology, environment variables, and database/Redis configuration. Read the more specific wiki guides for command behavior before changing user-facing bot features.
- Keep changes scoped to the requested behavior. Update migrations when database schema changes, and update docs when configuration or deployment requirements change.
- Before adding a helper or feature, look for existing shared utilities, interfaces, models, services, and controllers that already own the behavior. Extend and reuse the appropriate abstraction instead of copying its implementation; keep table-specific database logic in that table's model and cross-layer contracts aligned.

## Validation and operator references
- `docs/wiki/Installation.md` is the source for production topology, supported runtime requirements, environment setup, migrations, seeding, and Nginx/PHP-FPM deployment.
- `docs/wiki/Admin-Guide.md` and the frontend Administrator Guide describe server settings. `docs/wiki/Superadmin-Guide.md` describes system-owner tools. User commands are documented in the frontend's `content/userCommands/` topics.
- Each application has its own lockfile and build process. Use the package scripts that apply to the changed component when validation is requested or otherwise appropriate; do not change generated build output by hand.
- Backend PHPUnit tests run through the Composer `test` script. Bot tests use Node's test runner through its package `test` script. The frontend provides a lint script and a build script.
- `README.md` includes project overview and Twitch live-alert environment setup. Update it or the installation docs when deployment requirements, credentials, callbacks, or operator actions change.

## GitHub release notes

When drafting GitHub release notes, compare the release tag range (for example, `release-4.4.2..HEAD`) and inspect the relevant commits or diff. Summarize user-visible changes across the bot, dashboard backend, and dashboard frontend; do not infer features from version bumps, file names, or broad commit messages alone.

Always verify and list the three independent component versions from `src/app/package.json`, `src/dashboard/backend/composer.json`, and `src/dashboard/frontend/package.json`. The Git tag/version and package versions may not match one another. If package metadata does not reflect the requested release, report the mismatch clearly instead of silently guessing or editing versions as part of writing notes.

Use concise, generic language suitable for a GitHub release. Organize notes under `[Changed]`, `[Added]`, `[Fixed]`, and `[Removed]` when requested. Include only categories supported by the diff; say when there are no entries or omit an empty category according to the requested format. Describe fixes as fixes, and distinguish additions, behavior changes, and removals. Include migration, environment, or other deployment steps only when the release actually requires them, and identify the relevant guide where useful. Do not include internal refactors unless they affect operators or users.
