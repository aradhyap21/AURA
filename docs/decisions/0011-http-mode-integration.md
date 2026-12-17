# ADR 0011: http-mode integration with the real backend

Status: accepted (2026-12-17)

## Context

The web app was built against an MSW mock; the FastAPI backend implements the same contract (`web/src/lib/api/types.ts`, [contract](../api/contract.md)). The two had never run together, so contract drift and http-only problems were invisible.

## Decisions

1. **Contract test.** `web/tests/contract/http-contract.test.ts` (Vitest, node environment) drives every method of the real `api` client against a live backend in a realistic order and checks each response's key set (extra and missing keys both fail) and value types against `types.ts`. Shape checkers live in the test, typed with `Spec<T>` so adding a field to a type forces the test to be updated. It runs only when `AURA_BACKEND_URL` is set, so `npm test` stays offline. A random demo user per run keeps it repeatable. Result of the first run: no key-set mismatches between backend and `types.ts`.
2. **Image URLs.** The backend returns `Source.imageUrl` as `/api/sources/{id}/image?t=...`. In http mode the API is on another origin, so one helper, `resolveApiUrl` (`web/src/lib/api/url.ts`), prefixes API-relative paths with the origin of `NEXT_PUBLIC_API_BASE_URL`. Absolute URLs and same-origin setups (mock mode, a reverse proxy with base `/api`) pass through unchanged. `SlideViewer` is the only consumer.
3. **e2e:http.** Playwright runs the same specs in a second mode (`AURA_E2E_MODE=http`, `npm run e2e:http`, project `http`). Its `webServer` array starts uvicorn from the repo root (fresh SQLite file and storage, demo auth on, heuristic AI, fixed image-signing secret) and a `next start` build made with the http env into a separate `distDir` (`.next-http`, via `NEXT_DIST_DIR`), because `NEXT_PUBLIC_*` values are baked in at build time. No spec is skipped in http mode: the backend seeds the same Operating Systems subject. `reuseExistingServer` is `false` so a stray dev server can never make a run test the wrong mode.
4. **Prerender fix found by http mode.** In mock mode `MockBoot` renders nothing until the worker is ready, which hid that `RequireAuth` used `useSearchParams`/`usePathname` outside a Suspense boundary; `next build` failed in http mode. `RequireAuth` now reads the query and hash from `window.location` at redirect time, and the `/app` layout wraps it in `Suspense`.
5. **Dev tooling.** `make dev` / `scripts/dev.sh` start both servers with demo auth, demo seed and the http env, and stop both (whole process trees) on Ctrl-C or when either exits.

## Consequences

- Contract changes must touch `types.ts`, the mock, the backend and `docs/api/contract.md` together; the contract test and `backend/tests/test_contract*.py` catch drift on the backend side, the unit tests on the mock side.
- Supabase JWT mode is not exercised by automated tests; the code path sends the Supabase access token (`web/src/lib/auth/auth.tsx`).
- The `e2e:http` script uses POSIX env syntax (`AURA_E2E_MODE=http ...`); on Windows run it from WSL or Git Bash.
