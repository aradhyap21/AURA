# FastAPI backend

Design: [docs/architecture/backend-design.md](../docs/architecture/backend-design.md). Contract: [docs/api/contract.md](../docs/api/contract.md).

## Run

From the repository root (the `aura_core` package must be importable):

```bash
pip install -r backend/requirements-dev.txt
uvicorn backend.app.main:app --reload --port 8000
```

Sign in with the demo token `demo.<id>` (`ALLOW_DEMO_AUTH=true`). Health check: `GET /api/health`.
All settings are environment variables listed in the design doc section 3 (`backend/app/config.py`).

## Test

```bash
python -m pytest backend/tests -q
```

Tests use a temp SQLite database and storage directory, `AI_PROVIDER=heuristic` and `WORKERS=0` (files are processed inline
after the response). They never touch the network and never import torch.

## Layout notes

- `app/services/learning/`: ports of the TypeScript learning rules (`PASS_MARK = 0.7` lives in `rules.py`).
- `app/services/processing/`: `extract.py` (chunks with locators), `segment.py` (topic drafts, past papers, syllabus),
  `rebuild.py` (stable topic ids, archiving, ranking version), `generation.py` (notes, pools, sources), `pipeline.py` (worker pool).
- `app/services/ai/`: `HeuristicProvider` (offline) and `NimProvider` (NVIDIA NIM through the OpenAI SDK).
- `app/seed.py` + `app/seed_data/os_seed.json`: the demo subject, generated from the web seed.
