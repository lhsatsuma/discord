# Installation and production deployment

This guide deploys the dashboard behind Nginx. Nginx serves the compiled React files and forwards API requests to the Laravel application through PHP-FPM. The Vite development server and Laravel's built-in development server are not production web servers.

The repository paths are:

- `src/app/` — Discord bot and scheduler (Node.js/TypeScript).
- `src/dashboard/backend/` — Laravel JSON API.
- `src/dashboard/frontend/` — React/Vite dashboard.

## Requirements

- PHP 8.3 or newer with the PHP extensions required by Laravel and the PostgreSQL/Redis drivers.
- Composer 2.2 or newer (Laravel 13 requires Composer Runtime API 2.2+).
- Node.js 22 or newer and npm.
- Python 3, `yt-dlp`, and FFmpeg on the bot host for music downloads and audio playback.
- PostgreSQL and Redis reachable by the bot and dashboard backend.
- Nginx with PHP-FPM configured for the installed PHP version.
- A Discord application with OAuth2 credentials and the bot credentials.
- HTTPS certificates for the dashboard and API hostnames.

Use your actual repository path and hostnames in the commands and Nginx examples below. The examples use `dashboard.example.com` and `api.example.com`.

## Database preparation

The bot and dashboard use the same PostgreSQL database. Create a database and a dedicated database user, then grant that user access. For an existing bot installation, back up the database before running migrations and retain the existing database; do not create a fresh database over it.

The Laravel migrations create the dashboard's user and token-related tables alongside the shared bot tables. Run migrations using the production backend `.env` as shown below.

## Install the Laravel API

From the repository root:

```sh
cd src/dashboard/backend
composer install --no-dev --optimize-autoloader
cp .env.example .env
```

Edit `.env` for the production environment. At minimum, set:

```dotenv
APP_NAME="DBIKE BOT Dashboard"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://api.example.com
FRONTEND_ORIGIN=https://dashboard.example.com
TRUSTED_PROXIES=127.0.0.1,::1

DISCORD_CLIENT_ID=your_discord_application_client_id
DISCORD_CLIENT_SECRET=your_discord_application_client_secret
DISCORD_REDIRECT_URI=https://dashboard.example.com/auth/callback
DISCORD_BOT_ID=your_bot_application_id
DISCORD_BOT_TOKEN=your_bot_token
DISCORD_SUPERADMIN_ID=your_discord_user_id

DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=your_database
DB_USERNAME=your_database_user
DB_PASSWORD=your_database_password

REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=null
CACHE_STORE=redis
REDIS_CACHE_DB=1
BOT_REDIS_DB=0
```

Set `DISCORD_REDIRECT_URI` to the frontend callback URL and add that exact URL to the Discord application's OAuth2 Redirects. Keep secrets out of source control. Configure the session, cache, and logging values appropriate to your deployment as well.

`DISCORD_SUPERADMIN_ID` is optional. When set to a Discord user ID, that account can manage dashboard settings for every active server configured for the bot, without needing to be a member or server administrator. It also enables the dashboard's **Superadmin** menu for bot process status and recent logs. Leave it empty to require the normal Discord server permission checks for all accounts.

The dashboard reads app and scheduler process information from Redis keys `ds-bot:app:info` and `ds-bot:scheduler:info`. The bot refreshes each key at the `DISCORD_BOT_HEARTBEAT` interval with a 600-second TTL. Ensure the bot and Laravel backend use the same Redis database (`REDIS_URL` and `BOT_REDIS_DB`). The dashboard superadmin tools still read log files from `src/app/`; the backend resolves this location from the monorepo layout by default, and `BOT_APP_PATH` can point to the bot installation when it is deployed elsewhere. If the bot's `LOG_DIR` differs from `logs/`, set `BOT_LOG_DIR` to that directory relative to `BOT_APP_PATH`.

The dashboard uses Redis for the user's manageable guilds that also have an active row in the `servers` table, and for Discord channel lists. Guild entries are rechecked against active server rows on cache reads and cached for 60 seconds; bot channel data is cached for 180 seconds. Saved server settings are still read from PostgreSQL. Laravel's OAuth state and JWT session cache use the configured `CACHE_STORE` (Redis in this example). `REDIS_CACHE_DB` separates Laravel cache entries from the bot's Redis database.

Generate the application key, apply migrations, seed the initial bot records, and build Laravel's production caches:

```sh
php artisan key:generate
php artisan migrate --force
php artisan db:seed --force
php artisan optimize:clear
php artisan optimize
```

`DatabaseSeeder` seeds the bot's initial joke and pickup-line records through `BotRecordsSeeder`; it does not create an example dashboard user. The records use `insertOrIgnore`, so rerunning the seeder does not duplicate those IDs. Users are created or updated when they authenticate with Discord.

Ensure the PHP-FPM account can write to `storage/` and `bootstrap/cache/`. Point the API Nginx document root at the Laravel `public/` directory only. After deploying code or changing environment values, clear and rebuild Laravel's optimization caches as needed, then reload PHP-FPM if your host requires it.

## Build the React frontend

Build the dashboard into Vite's static `dist/` output:

```sh
cd src/dashboard/frontend
npm ci
npm run build
```

Configure Nginx to serve the generated `dist/` directory. Re-run `npm run build` after frontend changes and deploy the resulting files. The browser calls the relative `/api/` path, so the frontend Nginx server should proxy that path to the Laravel API.

## Nginx example

This example uses a loopback-only API listener on port `8081`. The frontend proxy reaches that listener locally, avoiding a second public DNS/TLS hop. Replace paths, certificates, PHP-FPM configuration, and hostnames for your server. If your hosting panel provides a PHP-FPM include such as `enable-php-85.conf`, use its PHP 8.5 handler in the API server block.

### Laravel API virtual host

```nginx
server {
    listen 443 ssl;
    server_name api.example.com;
    root /absolute/path/to/repository/src/dashboard/backend/public;
    index index.php;

    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "default-src 'self'; base-uri 'self'; form-action 'self' https://discord.com; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: https://cdn.discordapp.com https://media.discordapp.net; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:" always;

    # Optional loopback listener for the frontend Nginx proxy.
    listen 127.0.0.1:8081;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location = /index.php {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root/index.php;
        fastcgi_param DOCUMENT_ROOT $document_root;
        fastcgi_pass unix:/path/to/php-fpm.sock;
    }

    location ~ \.php$ { return 404; }
    location ~ /\. { deny all; }
}
```

Use the actual PHP-FPM socket or TCP address configured on your host. Do not expose the loopback listener publicly. If you use a panel-managed PHP include, avoid defining a second conflicting PHP handler.

### React frontend virtual host

```nginx
server {
    listen 443 ssl;
    server_name dashboard.example.com;
    root /absolute/path/to/repository/src/dashboard/frontend/dist;
    index index.html;

    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;

    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "default-src 'self'; base-uri 'self'; form-action 'self' https://discord.com; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: https://cdn.discordapp.com https://media.discordapp.net; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:" always;

    location ^~ /api/ {
        proxy_pass http://127.0.0.1:8081;
        proxy_set_header Host api.example.com;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

The `proxy_pass` intentionally has no trailing slash, preserving `/api/...` when forwarding requests. Add separate port 80 server blocks that redirect each hostname to HTTPS, if TLS termination is performed by this Nginx. Validate and reload Nginx after editing:

```sh
nginx -t
systemctl reload nginx
```

Check that the API responds through the frontend origin at `https://dashboard.example.com/api/...` and that the Discord callback returns to `https://dashboard.example.com/auth/callback`.

`TRUSTED_PROXIES` must list the IP addresses of the proxies that connect directly to PHP-FPM. Keep the loopback defaults for the Nginx example above; if a container or load balancer is in front of Laravel, set the exact private proxy addresses instead. This lets Laravel apply IP-based throttles to the original client address.

## Install the Discord bot and scheduler

Configure the bot independently of the dashboard API. From the repository root:

```sh
cd src/app
npm ci
cp .env-example .env
```

Fill in `.env` with the Discord bot credentials, PostgreSQL connection, Redis URL, and any optional Reddit/Imgur credentials used by enabled features. Set `DISCORD_BOT_SEND_COMMANDS_API=true` if this installation should publish or update application commands through the Discord API.

Install the external music tools on the bot host and make sure `yt-dlp` and `ffmpeg` are available on the PATH used by PM2. On Debian/Ubuntu:

```sh
sudo apt-get update
sudo apt-get install -y ffmpeg pipx
pipx ensurepath
pipx install "yt-dlp[default]"
```

The `default` dependency group installs yt-dlp's YouTube challenge solver scripts. The bot also tells yt-dlp to use the Node.js runtime already required by the bot. Restart the shell after `pipx ensurepath` if required, then verify both commands with `yt-dlp --version` and `ffmpeg -version`. Tracks stream through yt-dlp and FFmpeg without being saved locally. The bot prefers audio-only formats up to 128 kbps, then falls back to the best available format with audio if none match.

YouTube may block automated yt-dlp requests with a sign-in verification. If this happens, configure `YTDLP_COOKIES_FILE` in `src/app/.env` to the path of a valid Netscape-format YouTube cookies file. Keep the file outside the repository, restrict access to the bot service account, and never commit or share it; cookies are credentials and expire. Restart the bot with `pm2 restart ecosystem.config.cjs --update-env` after changing the setting. The next `/music join` also removes legacy cached music files for that server queue.

Install PM2 globally and start the two configured processes from `src/app/`:

```sh
npm install --global pm2
pm2 start ecosystem.config.cjs
pm2 status
pm2 save
pm2 startup
```

Run the command printed by `pm2 startup` with the required system permissions to enable PM2 at boot. The ecosystem file starts the app and scheduler as separate single-instance processes, loads `.env` from `src/app/`, passes the package version from `package.json`, and restarts a process if it exits. These are long-running processes, not HTTP servers. Use `pm2 logs dbike-bot-app` or `pm2 logs dbike-bot-scheduler` to inspect output. After deploying code or changing `.env`, run `pm2 restart ecosystem.config.cjs --update-env` from `src/app/`.

## Updates

For a backend release, install production Composer dependencies, run any new migrations with `--force`, clear and rebuild Laravel caches, and reload PHP-FPM if needed. For a frontend release, install the locked npm dependencies and rebuild `dist/`. Restart the bot and scheduler after updating their code or configuration.

## Related topics

- [Superadmin Guide](Superadmin-Guide)
- [Admin Guide](Admin-Guide)
- [Architecture](Superadministrator-Architecture)

Member commands are documented on the dashboard under **User Commands**.
