# Dashboard backend guidance

- Use the PHP and Composer versions declared by the repository and CI.
- Keep dependency changes intentional and commit the matching `composer.lock`.
- Do not install tools or run remote shell scripts as part of routine code changes.
- Preserve existing Laravel conventions and keep credentials in environment variables.

The root `AGENTS.md` describes shared architecture, database conventions, migration rules, and cross-system contracts. This file adds implementation guidance for `src/dashboard/backend/`, the Laravel JSON API. The React frontend is a separate application; Laravel is not the browser page server.

## Backend architecture

- API routes are declared in `routes/api.php`. Keep endpoint paths under `/api` and keep browser routes in the frontend router; these are separate namespaces.
- Controllers live in `app/Http/Controllers/`. Use controllers for HTTP validation, authorization handoff, status codes, and response shaping. Put reusable workflows in `app/Services/`, Discord HTTP integration in `app/Lib/`, and schema-backed records in `app/Models/`.
- `DashboardAuthController` owns Discord OAuth exchange, dashboard session issuance, the current-user endpoint, and public configuration. `DashboardJwtMiddleware` authenticates bearer-token API requests.
- `AdminConfigController` and related services enforce the signed-in user's current Discord guild membership and management permissions. Superadmin endpoints belong to `SuperadminController` or the relevant content controller and must use the existing superadmin authorization service.
- `TwitchWebhookController` validates unauthenticated EventSub deliveries. `TwitchEventSub` owns Twitch API subscription workflows. Keep signature validation, webhook challenge handling, duplicate-delivery protection, Redis publishing, and bot consumer payloads aligned.
- Backend migrations and Eloquent models own the dashboard schema. The bot uses separate TypeScript table models; preserve cross-system table and payload contracts.

## Authorization, validation, and API contracts

- Treat every frontend value as untrusted. Validate request bodies and route parameters before using them in a query or external API request.
- For every protected server-specific endpoint, independently authorize the current user for the requested guild. A server ID or permission claim sent by the browser is not proof of access. Use the existing Discord guild authorization service rather than duplicating permission logic in controllers.
- Keep public endpoints narrow and deliberate. OAuth entry/exchange/failure routes, `/public-config`, and the Twitch webhook are intentionally unauthenticated; apply their configured throttles and validate all public input. All other dashboard routes should retain the `dashboard.jwt` middleware.
- Return stable JSON response shapes and predictable HTTP status codes. When changing a contract, update the frontend API caller and its TypeScript types in the same change.
- Keep Discord credentials, OAuth callback/origin settings, JWT settings, database/Redis credentials, webhook secrets, trusted proxy configuration, and optional process/log paths in environment configuration. Never log tokens or secrets.

## Database, migrations, and caching

- All per-server configuration belongs in `server_config`. Reuse the existing `ServerConfig` model and configuration services; do not introduce parallel feature-specific configuration tables or columns on `servers`.
- Every application table must include the shared audit fields:

  ```php
  $table->uuid('id')->primary();
  $table->timestamp('created_at')->default(DB::raw('CURRENT_TIMESTAMP'));
  $table->timestamp('updated_at')->default(DB::raw('CURRENT_TIMESTAMP'));
  $table->string('created_by')->default('SYSTEM');
  ```

- A table scoped to both a guild and member uses the shared composite member key. A guild-scoped table without a member references `servers.id`:

  ```php
  $table->string('server');
  $table->string('user_id');
  $table->foreign(['server', 'user_id'])->references(['server', 'user_id'])->on('server_members');
  ```

  ```php
  $table->string('server');
  $table->foreign('server')->references('id')->on('servers');
  ```

- Give needed unique constraints and indexes stable explicit names. New shared feature tables must coordinate migration, Eloquent model, bot model, and affected seeders.
- Treat deployed migration history as immutable. Add a forward migration for a shipped schema change, make `up()` fail when its expected source schema is missing, and make `down()` reverse the change in the correct dependency order.
- Use the existing Redis cache and event conventions. The bot caches server settings; invalidate the relevant entry or publish its established update event after successful settings writes. Do not make public requests repeatedly aggregate large content tables.
- `/api/public-config` returns app and scheduler status/version, active server count, and game category, Trivia question, and Hangman word totals for `en-US` and `pt-BR`; content counts include pending content. Cache totals in Redis under `dashboard:public:game-content-stats:v1` for five minutes. If Redis is unavailable, leave totals unavailable rather than querying aggregates for every public request.
- Twitch EventSub publication uses `discord-bot:twitch-stream-online`; keep its JSON shape synchronized with the scheduler watcher in `src/app/src/controllers/schedulers/redisWatch/`.

## Backend feature ownership

- `AdminConfigController` and its services own per-guild settings and authorization. Settings cover locale, moderation and channel rules, birthdays, memes, voice/welcome behavior, Trivia, Twitch alerts, and Community Court. Keep modular settings writes limited to the requested setting group; each group controller only accepts and validates its own configuration codes. Adjacent groups' fields are ignored by the dispatcher.
- `TriviaContentController` and `HangmanContentController` own shared libraries, guild content, and member submissions. Superadmin review and approval operations belong in `SuperadminController` or the relevant content controller.
- `SuperadminController` also serves process status and app/scheduler logs. Keep log paths and process data bounded and restricted to authorized superadmins.
- Process metadata comes from Redis keys `ds-bot:app:info` and `ds-bot:scheduler:info` through the `bot_cache` connection. The bot refreshes each record with a 600-second TTL; process status is based on heartbeat freshness, not a PID check on the API host. `BOT_APP_PATH` is used to locate log files, not process metadata.

## Implementation and verification

- Prefer Laravel validation, policies/middleware, dependency injection, and framework response helpers over hand-built request parsing or raw output.
- Keep reads and writes bounded. Select only the fields the endpoint needs, avoid redundant per-record queries, and preserve pagination/limits for list endpoints.
- Keep frontend-oriented response presentation out of persistence models. Put reusable business rules in services and keep Eloquent models focused on their records and relationships.
- Use `composer test` from `src/dashboard/backend/` for PHPUnit tests when requested or when relevant. Follow the repository's PHP/Composer versions and existing formatting conventions; do not add a formatter or dependency for a one-off change.
- Check route middleware and authorization whenever adding an endpoint. When changing migrations, verify both migration directions where practical and document required operator steps in the relevant installation/admin guide.
