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
- `NEXT_PUBLIC_API_MODE=http`: calls the backend at `NEXT_PUBLIC_API_BASE_URL` (default `/api`).
- Optional sign-in with Supabase: set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Without them, use the demo login ("Try the demo" on `/login`).

## Resetting mock data

Settings, then Delete account, or clear the site's data (localStorage) in the browser.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Vitest unit tests |
| `npm run lint` | ESLint |
| `npm run e2e` | Playwright golden path and axe accessibility checks (builds and starts the app, mock mode) |

Playwright uses the preinstalled Chromium at `/opt/pw-browsers/chromium` (see `playwright.config.ts`). If your Chromium lives elsewhere, change `executablePath` there, or run `npx playwright install chromium` locally and remove the option.
