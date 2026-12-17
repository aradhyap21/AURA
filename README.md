# AURA: your notes, turned into what to study tonight

AURA turns a student's own course material (PDF, slides, Word, text, scans, photos) into a prioritised, self-testing revision session. Upload a subject, see which topics matter most, quiz yourself up Bloom's six levels, fix misconceptions, and follow a time-boxed plan for tonight.

## Repository layout

```
web/         Next.js 16 + Tailwind + shadcn/ui frontend (mock API via MSW, or the real backend)
backend/     FastAPI production API (SQLAlchemy, background processing, AI provider abstraction)
aura_core/   Reusable document-processing library: extraction (PDF/DOCX/PPTX/TXT/OCR), topic ranking, schemas
research/    ML research and the original v1 pipeline (BART/T5 training, evaluation, dataset). Not used by the live product
docs/        Product, architecture, API, decisions (ADRs), operations. Start at docs/README.md
```

## Quick start

```bash
# Frontend with the mock API (no backend, no accounts needed)
cd web && npm install && npm run dev        # http://localhost:3000
# See web/README.md for modes, scripts and tests

# Frontend and real backend together (http mode); Ctrl-C stops both
pip install -r backend/requirements.txt -r aura_core/requirements.txt
make dev                                    # web http://localhost:3000, API http://localhost:8000

# Backend alone (see docs/operations/local-development.md)
ALLOW_DEMO_AUTH=true uvicorn backend.app.main:app --reload   # http://localhost:8000

# Library tests
pip install -r aura_core/requirements.txt pytest && python -m pytest aura_core/tests
```

Copy `.env.example` to `.env` and set `NVIDIA_API_KEY` to enable NVIDIA NIM generation. Without a key the backend uses its heuristic provider.

## Documentation

Everything lives under [docs/](docs/README.md): [PRD](docs/product/prd.md), [roadmap](docs/product/roadmap.md), [architecture](docs/architecture/overview.md), [backend design](docs/architecture/backend-design.md), [API contract](docs/api/contract.md) and [decision records](docs/decisions/).

## Research code

The original Streamlit-era pipeline and ML experiments are kept runnable in [research/](research/README.md).
