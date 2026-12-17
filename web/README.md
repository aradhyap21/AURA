# AURA web app

Next.js 16 (App Router), TypeScript, Tailwind v4, shadcn/ui. Talks to the AURA API, or to an in-browser mock (MSW) when no backend is running.

Product, architecture and API docs live in [`../docs`](../docs/README.md). See especially [architecture/frontend.md](../docs/architecture/frontend.md), [operations/local-development.md](../docs/operations/local-development.md) and [operations/testing.md](../docs/operations/testing.md).

## Setup

```bash
npm i
cp .env.example .env.local
npm run dev        # http://localhost:3000
```

## Modes

- `NEXT_PUBLIC_API_MODE=mock` (default): MSW serves a seeded "Operating Systems" subject from localStorage. No backend needed.
- `NEXT_PUBLIC_API_MODE=http`: calls the backend at `NEXT_PUBLIC_API_BASE_URL` (default `/api`). The default `/api` is relative to the web app, so it needs a reverse proxy that forwards `/api` to the backend. Otherwise set `NEXT_PUBLIC_API_BASE_URL` to the backend's URL, for example `http://localhost:8000/api` (and allow the web origin in the backend's `CORS_ORIGINS`).
- Optional sign-in with Supabase: set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Without them, use the demo login ("Try the demo" on `/login`). The demo button shows in mock mode, and in http mode only when `NEXT_PUBLIC_DEMO_LOGIN=true` (dev backends with `ALLOW_DEMO_AUTH=true`; `make dev`, `scripts/dev.sh` and `npm run e2e:http` set it).

## Resetting mock data

Settings, then Delete account, or clear the site's data (localStorage) in the browser.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Vitest unit tests |
| `npm run lint` | ESLint |
| `npm run e2e` | Playwright golden path, slide image and axe accessibility checks (builds and starts the app, mock mode) |
| `npm run e2e:http` | The same specs against the real backend (starts uvicorn from the repo root plus a `next start` build in http mode) |
| `npm run test:contract` | Contract probe against a live backend; needs `AURA_BACKEND_URL` (see testing docs) |

Playwright picks Chromium in this order: `PW_CHROMIUM_PATH` if set, else `/opt/pw-browsers/chromium` if it exists, else its own download (`npx playwright install chromium`). Playwright starts its own servers and never reuses ones already running (`reuseExistingServer: false`), so stop `npm run dev` first; ports 3000 (and 8000 for `e2e:http`) must be free. `@playwright/test` is pinned to 1.63.0 and `@axe-core/playwright` to 4.14.1.

http mode (`NEXT_PUBLIC_API_MODE=http`) builds into `.next-http` so it does not clobber the mock build in `.next`.
