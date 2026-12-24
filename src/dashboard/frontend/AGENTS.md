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

# Dashboard frontend guidance

This guide applies to the React/Vite application in `src/dashboard/frontend/`. The repository root `AGENTS.md` contains shared architecture and cross-system contracts; `src/dashboard/backend/AGENTS.md` covers the Laravel JSON API.

## Application architecture

- This package builds a static frontend. Laravel serves the separate JSON API under `/api`; do not add browser pages to the Laravel application or treat backend route paths as frontend routes.
- `src/main.tsx` mounts the React app. `App.tsx` owns session state, shared API loading, and page selection. `router.ts` parses browser paths and owns route resolution.
- `pages/` contains screens, `components/` contains reusable UI and dashboard shell pieces, `lib/` contains API/public-config/Markdown helpers, `types/` contains shared frontend types, and `content/` contains user-facing Markdown.
- Authenticated API calls go through `lib/api.ts`. Public landing-page configuration is loaded through `lib/publicConfig.ts` and `/api/public-config`. Keep request/response TypeScript types synchronized with Laravel contracts.
- Discord OAuth is completed by the Laravel backend. The frontend exchanges the callback code, stores the returned dashboard JWT using the existing session flow, and sends it as a bearer token through the API helper. Do not put Discord bot credentials, webhook secrets, or backend secrets in frontend code or Vite environment values.

## Dashboard feature map

- Public pages include the landing page, User Guide, Administrator Guide, terms, and privacy pages. Signed-in pages include server overview/settings, shared Trivia/game content libraries, Hangman word content, and superadmin review and process/log tools.
- Per-server settings cover locale, moderation and channel rules, birthdays, memes, voice and welcome messages, Trivia, Twitch alerts, and Community Court. Settings sections save independently through the backend API; each page submits only its relevant fields via `/servers/${serverId}/config?group={page}`. The locale page sends only `locale` in its payload, without cross-group dependencies such as `trivia_categories`.
- The landing page displays app and scheduler status/version, active server count, and game category, Trivia question, and Hangman word totals for `en-US` and `pt-BR`. It consumes `/api/public-config`; keep the response type synchronized with Laravel and let the backend own content aggregation and Redis caching.
- Content administration includes shared Trivia/game categories and questions, Hangman words/hints, member submissions, and superadmin approval/rejection. Follow existing server/admin access checks and do not imply that browser-visible guilds confer backend permission.

## Routing, state, and API behavior

- When adding or renaming a browser page, update `router.ts`, `App.tsx` page selection if needed, and every navigation/link that points to the route. Preserve query strings and hash behavior when a route uses them.
- Keep shared session and cross-page loading in `App.tsx`; keep page-specific state in the page or a focused component. Avoid duplicating token handling or raw fetch logic across screens.
- Use `api.ts` for authenticated API calls and its established error handling. Use `publicConfig.ts` for public configuration rather than creating a second fetch/cache path.
- Treat API responses as untrusted runtime data even when TypeScript types exist. Handle loading, empty, and error states. Do not assume the user can manage a server because it is visible in browser state; the backend authorizes each protected server request.
- Server settings are modular: each settings section should submit only its relevant configuration through the existing API shape. Avoid restoring a single save action that posts every setting section together.
- Keep public config cache behavior server-side. The frontend may cache/reuse loaded public config according to `lib/publicConfig.ts`, but must not replace Laravel's Redis aggregation cache with frequent polling.

## Content and user guides

- User command guide topics are individual Markdown files under `src/content/userCommands/`, with one topic per sidebar entry. Keep the sidebar group, label, hash ID, and imported file synchronized in `pages/UserGuidePage.tsx`.
- Show only the selected user-guide topic; do not combine unrelated command topics into one rendered section. Preserve sidebar hash navigation.
- Markdown topics start with the repository MIT license in an HTML comment. `lib/renderMarkdown.tsx` strips that leading notice before rendering; preserve it when editing or adding a guide.
- Put shared UI in `components/` only when more than one page needs it or it represents a clear reusable dashboard control. Keep page-specific behavior close to its page.

## UI and accessibility

- Follow existing CSS tokens, theme, spacing, and responsive layout patterns in `App.css`, `index.css`, and component styles. Avoid introducing a second styling system or dependencies without a concrete need.
- Use semantic controls and labels; ensure buttons, tabs, dialogs, and forms work with keyboard focus and have accessible names. Keep focus visible and provide text alternatives for status communicated by color.
- Keep destructive or irreversible dashboard actions explicit and use the existing confirmation patterns where available. Show server-side validation errors in a useful, non-sensitive form.
- Do not expose internal implementation detail, raw exception traces, access tokens, or credentials in user-facing UI.

## Validation and generated output

- Run `npm run lint` from `src/dashboard/frontend/` for ESLint and `npm run build` for TypeScript/Vite production validation when appropriate or requested.
- The deployable site is Vite's generated `dist/` output. Edit source files and let the build regenerate artifacts; do not hand-edit minified/generated output.
- Do not add dependencies when existing React, browser APIs, and shared components are sufficient. Keep the frontend package version independent of the bot and backend versions.
- For API changes, inspect the corresponding Laravel route/controller/service and update both sides together. For browser-route changes, update router resolution and navigation together.
