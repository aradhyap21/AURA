# Roadmap

Sizes: S = days, M = 1 to 2 weeks, L = 3 to 6 weeks (one engineer).

## Now: frontend plus working backend v1

| Item | Why | Depends on | Size |
|---|---|---|---|
| Frontend against the mock API (MSW) | Ship and test every screen with no backend or accounts | design spec | done (in progress by B-track) |
| Backend v1: FastAPI, SQLite, background processing | Real persistence and multi-user behaviour; same contract as the mock | [backend-design](../architecture/backend-design.md), `aura_core` | L |
| Heuristic AI provider (no network) | The product works with no key and no cost; deterministic tests | backend skeleton | M |
| Learning rules port (Python) | Identical behaviour mock vs real | `web/src/lib/learning` | S |
| Repo restructure, secrets removal, docs | Maintainable base; leaked key out of code | none | S (this change) |

## Next

| Item | Why | Depends on | Size |
|---|---|---|---|
| NIM-powered generation | Better notes, MCQs, written marking and Ask than extractive heuristics | `NVIDIA_API_KEY`, provider abstraction | M |
| OCR + vision diagrams | Scanned pages, photos and slide diagrams become searchable and described | tesseract in deploy image, vision model on NIM | M |
| Past-paper question mapping (better) | Embeddings instead of keyword overlap; sharper priority boost and "how it's asked" | NIM or local embeddings | M |
| Syllabus gap detection (better) | Reliable unit parsing across formats | past-paper work | S |
| Email notifications | "Your subject is ready" when processing finishes after the tab is closed | transactional email provider | S |
| Supabase auth + storage in prod | Real accounts, private object storage, Postgres | Supabase project, `SUPABASE_JWT_SECRET` | M |
| Postgres and Alembic migrations | Production database | ADR 0005 | S |
| Job queue (RQ/Celery) | Survive restarts, scale workers beyond one process | Postgres, Redis | M |

## Later

| Item | Why | Depends on | Size |
|---|---|---|---|
| Sharing subjects with classmates | Study groups; growth loop | accounts, permissions model | L |
| Mobile polish / PWA | Students revise on phones | frontend stable | M |
| Spaced repetition across days | Retention beyond the exam night | question history, scheduler | M |
| Concept map revisit | Dropped from v1; reconsider with topic graph | topic graph from material | M |
| Analytics (privacy-respecting) | Measure the success metrics | consent UI | S |
| Premium tiers / payments | Sustainability | usage data | L |
