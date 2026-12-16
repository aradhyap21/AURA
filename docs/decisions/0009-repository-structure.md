# ADR 0009: Repository structure

Status: accepted · Date: 2026-12-16

## Context

The repository was a flat Python project: v1 modules, training scripts, a dataset folder, template dumps, tracked `__pycache__`, a Windows-path script and a root `main.py`, next to the new `web/` app. Imports like `from models.schemas import ...` and a clashing `models.py` / `models/` made reuse awkward.

## Decision

Split by purpose, moving files with `git mv` to keep history:

```
web/        Next.js frontend
backend/    production FastAPI API
aura_core/  reusable processing library (extraction, topics, schemas, analyze) used by the backend
research/   v1 pipeline (pipeline_v1), training, dataset, explainer, diagrams
docs/       all documentation (superpowers/ left in place for tooling)
```

Delete the root `main.py` (superseded by `backend/`), the template dumps, `fix_style.py` and tracked caches; ignore `__pycache__`. Requirements are split per area (`aura_core/requirements.txt`, `research/requirements.txt`, later `backend/requirements.txt`). v1 `models.py` becomes `legacy_models.py`. Hard-coded NVIDIA keys are replaced by `NVIDIA_API_KEY` (see security.md).

## Alternatives considered

- Monorepo with a Python package: a heavier setup for no current benefit.
- Separate repositories: harder to keep the contract and docs in step.
- Keep flat: the status quo that caused the problems.

## Consequences

- Clear ownership and light dependencies: the backend needs only `aura_core`, never torch.
- v1 tests run from the repo root via `research/pipeline_v1/conftest.py`.
- Tools that referenced old paths must be updated; docs/superpowers paths are unchanged on purpose.
