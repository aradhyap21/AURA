# ADR 0005: FastAPI backend, SQLite in development, Postgres in production

Status: accepted · Date: 2026-12-16

## Context

The processing and AI code is Python, and the existing library is already used with FastAPI. We need a simple dev setup and a production-grade database.

## Decision

Build the backend in FastAPI with SQLAlchemy 2.0 (sync). `DATABASE_URL` selects the engine: SQLite (`sqlite:///./aura.db`) by default for development and tests, Postgres in production. Background work runs in an in-process thread pool (`WORKERS`). Pydantic v2 schemas mirror the TypeScript types with camelCase aliases. Tables are created with `create_all` in development; Alembic migrations are introduced with Postgres (roadmap).

## Alternatives considered

- Django: heavier, less aligned with the existing FastAPI code.
- Async SQLAlchemy: more complexity for little gain; the heavy work is CPU-bound in workers anyway.
- Celery/RQ now: needs Redis; deferred until scale requires it (roadmap).

## Consequences

- One-command local setup, fast tests on in-memory SQLite.
- An in-process pool loses queued jobs on restart; on startup, files left in a non-final stage are re-queued.
- Portable SQL only (no Postgres-specific types) until migrations land.
