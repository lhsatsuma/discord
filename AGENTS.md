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

- `src/app/` - Node.js and TypeScript Discord bot plus scheduler. See `src/app/AGENTS.md` for bot architecture, commands, interactions, models, and process design.
- `src/dashboard/backend/` - Laravel JSON API. See `src/dashboard/backend/AGENTS.md` for API, authorization, persistence, migrations, caching, and EventSub practices.
- `src/dashboard/frontend/` - React and Vite dashboard. See `src/dashboard/frontend/AGENTS.md` for routes, UI, client state, API integration, and content guides.
- `docs/wiki/` - installation, system, administrator, and user documentation.

The bot, backend, and frontend have independent versions and deployment artifacts. Read `src/app/package.json`, `src/dashboard/backend/composer.json`, and `src/dashboard/frontend/package.json`; never assume their versions match.

Each subsystem guide applies within its directory and supplements this shared guide. Read the local guide before making changes in that system. For work spanning systems, inspect all affected layers and keep their contracts synchronized.

## Cross-system architecture and data flows

- PostgreSQL is shared by the bot and dashboard backend. The bot uses TypeScript models and `includes/database/database_pg.ts`; the backend owns Laravel migrations and Eloquent models. Coordinate shared schema changes across both layers. Detailed SQL, model, migration, and transaction rules are in the matching subsystem guides.
- Per-server settings belong in `server_config`. When a backend settings write changes bot behavior, preserve the existing cache invalidation or Redis update event.
- `game_rankings` is the authoritative per-server game points total used by `/ranking`; scoring behavior and bot write ownership are documented in `src/app/AGENTS.md`.
- Redis supports bot caching and cross-process events. Keep publishers, channel names, and payload shapes synchronized. Laravel Twitch EventSub publishes `discord-bot:twitch-stream-online`, consumed by the bot scheduler watcher. The app listens to `discord-bot:server-locale-updated` to refresh guild slash-command registration.
- Dashboard OAuth and JWT sessions are handled by Laravel. The frontend exchanges the OAuth callback code and sends the bearer token; the backend must still verify guild permissions on each protected server request.
- Shared public content totals are exposed through `/api/public-config`. The backend owns their Redis cache behavior; frontend types and rendering must match the response contract.

Avoid duplicating implementation logic. Extract reused behavior into a helper, model, service, interface, or controller at the correct system boundary. Across applications, share stable API/data contracts and keep implementations local to their compatible runtime.

## Change guidance

- **New-file license requirement:** Start each new first-party text/source file with the full MIT License notice from the repository `LICENSE`, using a valid comment syntax. For PHP, keep `<?php` first and put the notice immediately after. For HTML or Blade, use a suitable comment without moving required declarations. JSON cannot contain comments; use supported `license` metadata where applicable. Do not add headers to binary assets.
- For changes spanning UI, API, and bot behavior, inspect all affected layers and keep request/response shapes consistent. Validate dashboard input server-side and authorize every protected guild operation in the backend.
- Keep credentials and deployment-specific paths in environment configuration. Use the relevant `.env.example` and installation guide; never add real secrets to source or documentation.
- Keep changes scoped. Reuse existing utilities, interfaces, models, services, and controllers; do not add dependencies or generated/minified artifacts when a source change is sufficient.
- Update docs when behavior, configuration, migrations, or deployment requirements change. `docs/wiki/Installation.md` is the source for supported runtime, environment, topology, migrations, and deployment. User command guides are under `src/dashboard/frontend/src/content/userCommands/`.

## Validation and operator references

- Use the scripts declared by the affected package: bot build/test in `src/app/`, backend tests through Composer in `src/dashboard/backend/`, and frontend lint/build in `src/dashboard/frontend/`.
- Read `docs/wiki/Admin-Guide.md` and the frontend Administrator Guide for server settings; read `docs/wiki/Superadmin-Guide.md` for system-owner tools.
- Each package has an independent lockfile and build. Do not edit generated output by hand.
- `README.md` includes the project overview and Twitch live-alert setup. Update it or the installation docs when credentials, callbacks, deployment, or operator actions change.

## GitHub release notes

When drafting GitHub release notes, compare the requested tag range (for example, `release-4.4.2..HEAD`) and inspect the relevant commits or diff. Summarize verified user-visible changes across the bot, backend, and frontend; do not infer features from version bumps, file names, or broad commit messages alone.

Always verify and list the independent versions from `src/app/package.json`, `src/dashboard/backend/composer.json`, and `src/dashboard/frontend/package.json`. The Git tag and package versions may differ; report a mismatch instead of guessing or changing versions as part of writing notes.

Use concise release language. Organize notes under `[Changed]`, `[Added]`, `[Fixed]`, and `[Removed]` when requested. Include only supported categories, distinguish additions, behavior changes, removals, and fixes, and include deployment steps only when the release requires them. Do not include internal refactors unless they affect users or operators.

Example of release notes:
```# DBIKE BOT v4.6.0

This release adds Community Court forms and live superadmin logs, and removes the daily Trivia question limit.

## Component versions

- **Bot application:** `4.6.0`
- **Dashboard backend:** `2.6.0`
- **Dashboard frontend:** `2.6.0`

## [Changed]

- Community Court case opening and defense now use forms.
- Trivia answer results now include the question.
- Superadmin process status and logs are combined in one dashboard view.

## [Added]

- Added live log updates for the bot and scheduler in the superadmin dashboard.
- Added PostgreSQL indexes for game, Trivia, Community Court, and ranking queries.

## [Fixed]

- Fixed dashboard saves to invalidate the bot’s server settings cache.
- Fixed game ranking lookups for players outside the top 10.

## [Removed]

- Removed the per-player daily Trivia question limit and its dashboard setting.

**Deployment note:** Apply the new PostgreSQL query indexes migration when deploying.```