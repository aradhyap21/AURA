# FastAPI backend

Design: [docs/architecture/backend-design.md](../docs/architecture/backend-design.md). Contract: [docs/api/contract.md](../docs/api/contract.md).

## Setup

Python 3.11+. From the repository root (the `aura_core` package must be importable):

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements-dev.txt
```

## Environment variables

Read by `backend/app/config.py` (a `.env` file in the working directory also works).

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./aura.db` | SQLAlchemy URL (SQLite for dev, Postgres for prod) |
| `STORAGE_DIR` | `./storage` | Uploaded files, rendered pages |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed origins |
| `ALLOW_DEMO_AUTH` | `false` | Accept `Bearer demo.<id>` tokens. `make dev`, `scripts/dev.sh` and the tests turn it on. The app refuses to start if it is on together with `SUPABASE_JWT_SECRET`, unless `ALLOW_DEMO_AUTH_IN_PROD=true` |
| `SUPABASE_JWT_SECRET` | empty | HS256 secret for real Supabase tokens |
| `SEED_DEMO_SUBJECT` | `false` | Give every new user the Operating Systems demo subject |
| `AI_PROVIDER` | `auto` | `auto`, `nim` or `heuristic` (offline) |
| `NVIDIA_API_KEY`, `NIM_MODEL`, `NIM_BASE_URL` | empty / Llama 3.1 8B / NVIDIA | NIM provider settings |
| `WORKERS` | `2` | File-processing threads (`0` = inline, used by tests) |
| `IMAGE_SIGNING_SECRET` | random per start (warns) | Signs `Source.imageUrl` tokens; set it so URLs survive restarts. Dev tooling uses `dev-insecure-signing-secret` |
| `MAX_REQUEST_BYTES` | `209715200` | Requests with a larger `Content-Length` get 413 (JSON bodies are capped at 64 KB) |
| `PROCESSING_TIMEOUT_S` | `300` | Time budget per file while reading it |

## Run

```bash
uvicorn backend.app.main:app --reload --port 8000
curl localhost:8000/api/health
curl -H "Authorization: Bearer demo.me" localhost:8000/api/subjects
```

Backend and web together: `make dev` (or `scripts/dev.sh`) from the repository root.

## Test

```bash
python -m pytest backend/tests -q
```

Tests use a temp SQLite database and storage directory, `AI_PROVIDER=heuristic` and `WORKERS=0`. They never touch the network and never import torch.
`test_contract*.py` pin the JSON key sets to `web/src/lib/api/types.ts`.

## Layout

- `app/routers/`: `me`, `subjects`, `files`, `topics`, `quiz` (quiz, placement, remediation), `written`, `plan`, `ask`.
- `app/services/learning/`: ports of the TypeScript rules (`rules.py`, `plan.py`, `limits.py`) plus `quiz.py`, `written.py`, `remediation.py`.
- `app/services/processing/`: extraction, topic segmentation and rebuild, generation, worker pool.
- `app/services/ai/`: `HeuristicProvider` (offline) and `NimProvider` (NVIDIA NIM through the OpenAI SDK).
- `app/seed.py` + `app/seed_data/os_seed.json`: the demo subject, generated from the web seed.
- `app/clock.py`: the UTC day used by the Ask limit.
