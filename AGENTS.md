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

## Software Engineering Principles

All code generated, modified, or refactored by AI agents MUST follow SOLID principles, Clean Code practices, and established software engineering best practices.

The primary goal is to produce code that is maintainable, readable, reusable, testable, scalable, and easy to extend.

### SOLID Principles

Apply the five SOLID principles consistently:

Single Responsibility Principle (SRP): Each class, method, and function must have a single, well-defined responsibility. Avoid classes or methods that handle multiple unrelated concerns.

Open/Closed Principle (OCP): Design components to allow new functionality through extension without unnecessarily modifying existing, stable code.

Liskov Substitution Principle (LSP): Subtypes must be interchangeable with their base types without changing the expected behavior of the application.

Interface Segregation Principle (ISP): Prefer small, focused interfaces over large interfaces that force implementations to depend on methods they do not need.

Dependency Inversion Principle (DIP): High-level modules must not depend directly on low-level implementation details. Depend on abstractions and use dependency injection where appropriate.

### Clean Code

All code must prioritize readability and simplicity.

Use descriptive, meaningful, and consistent names for variables, functions, classes, interfaces, and methods.

Keep functions and methods small, focused, and limited to a single responsibility.

Avoid deeply nested conditionals and excessive complexity. Prefer early returns and guard clauses when appropriate.

Avoid duplicated code (DRY - Don't Repeat Yourself). Extract reusable logic when it provides a clear benefit.

Avoid unnecessary abstractions, premature optimization, and overengineering.

Keep business logic separate from infrastructure, presentation, and data access concerns.

Avoid magic numbers and magic strings. Use constants, enums, or configuration where appropriate.

Avoid unnecessary comments. Code should be self-explanatory; comments should explain intent, business rules, or non-obvious decisions.

Handle errors and exceptions explicitly. Never silently swallow exceptions or hide failures.

Avoid unnecessary side effects. Functions should have predictable behavior.

Remove dead code, unused variables, obsolete methods, and unnecessary dependencies.

### Architecture and Separation of Concerns

Maintain clear boundaries between application layers and responsibilities.

Follow the existing project architecture and established conventions.

Keep controllers, routes, and entry points thin. Delegate business logic to appropriate application or domain services.

Keep database queries and persistence logic separated from business rules when the architecture supports it.

Use dependency injection instead of tightly coupling components to concrete implementations.

Prefer composition over inheritance unless inheritance provides a clear and justified advantage.

Avoid circular dependencies between modules.

Do not introduce architectural patterns, interfaces, classes, or abstractions without a concrete justification.

### Maintainability and Reusability

Before implementing new functionality, inspect existing code and identify reusable components.

Prefer extending existing functionality over creating duplicated implementations.

Keep modules cohesive and minimize coupling between unrelated components.

Ensure that changes do not introduce unnecessary breaking changes.

Maintain backward compatibility unless explicitly requested otherwise.

Follow the project's existing naming conventions, directory structure, formatting, and coding standards.

### Testing and Reliability

Write unit tests for business logic and critical application behavior.

Write integration tests when multiple components or external dependencies interact.

Cover expected behavior, edge cases, and failure scenarios.

Do not modify or remove existing tests simply to make an implementation pass.

Ensure that refactoring preserves existing functionality.

Never claim that code is tested or working without actually executing the relevant tests or verification commands.

### Code Modification Guidelines

Before modifying code:

Analyze the existing implementation and understand its responsibilities.

Identify dependencies, integrations, and potential side effects.

Check whether existing components can be reused.

Choose the simplest solution that satisfies the requirements while respecting the established architecture.

When implementing changes:

Follow SOLID and Clean Code principles.

Keep changes focused on the requested functionality.

Avoid unrelated modifications and unnecessary refactoring.

Preserve existing behavior unless the requirements explicitly demand a change.

Update or create tests when necessary.

Remove obsolete code introduced or made unnecessary by the changes.

### Decision-Making Rules

When multiple implementations are possible:

Prefer simplicity over complexity.

Prefer readability over clever or overly compact code.

Prefer explicit behavior over implicit behavior.

Prefer composition and dependency injection over tight coupling.

Prefer reusable solutions when reuse is genuinely justified.

Prefer established project conventions over introducing new patterns.

Do not sacrifice maintainability for short-term implementation speed.

IMPORTANT: SOLID and Clean Code principles must be applied pragmatically. Do not introduce unnecessary interfaces, abstractions, design patterns, or additional layers merely to satisfy a principle. Every architectural decision must provide a measurable benefit in readability, maintainability, testability, or extensibility.

If an existing implementation violates these principles, evaluate whether correcting it is necessary for the requested task. Avoid large-scale refactoring unless explicitly requested.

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