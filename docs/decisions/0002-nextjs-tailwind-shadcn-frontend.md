# ADR 0002: Next.js, Tailwind and shadcn/ui frontend

Status: accepted · Date: 2026-12-16

## Context

Competing with notes sites means the landing page must rank in search and the app screens must feel polished and be quick to build. Options were compared in the design spec section 3.

## Decision

Use Next.js (App Router, TypeScript) with Tailwind CSS and shadcn/ui, in `web/`. TanStack Query for server state, next-themes for light and dark, Lucide icons, Vitest and Playwright for tests.

## Alternatives considered

- React (Vite) SPA: simplest for app screens, weak for SEO without extra work.
- SvelteKit: good, smaller ecosystem and hiring pool.

## Consequences

- Server-rendered, indexable landing page with no extra work.
- Vercel free-tier hosting is possible.
- Larger framework surface than a Vite SPA.
