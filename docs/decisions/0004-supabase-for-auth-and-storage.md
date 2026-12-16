# ADR 0004: Supabase for authentication and storage

Status: accepted · Date: 2026-12-16

## Context

Students need accounts (Google and email) with private data. Building auth and file storage ourselves is slow and risky.

## Decision

Use Supabase Auth for sign-in (Google, email and password) and optionally Supabase Storage (private buckets) and Postgres in production. The browser uses Supabase only for sign-in and uploads; all app data reads and writes go through FastAPI, which owns the schema and migrations. FastAPI verifies the Supabase JWT (HS256, aud `authenticated`, `sub` = user id). A `demo.<id>` token path (`ALLOW_DEMO_AUTH`) keeps local development and tests free of external accounts. Row-level security stays enabled as a second line of defence.

## Alternatives considered

- Auth0 or Clerk: good, but separate from storage and the database.
- Self-built password auth: more security work, no gain.
- Direct Supabase queries from the browser: splits business logic between client and database.

## Consequences

- Production needs a Supabase project and `SUPABASE_JWT_SECRET`.
- Demo auth must be disabled in production (security.md).
- The storage module is isolated so local disk can be swapped for Supabase Storage.
