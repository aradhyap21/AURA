# Local development

Prerequisites: Node 20+, Python 3.11+.

## Frontend, mock mode (no backend)

```bash
cd web
npm install
npm run dev          # http://localhost:3000
```

Mock mode is the default: MSW intercepts `/api/*`, state is kept per user in localStorage, and "demo login" needs no accounts. Reset by deleting the site data or using Settings, delete account.

## Backend

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r aura_core/requirements.txt -r backend/requirements.txt
cp .env.example .env            # optional: set NVIDIA_API_KEY
export $(grep -v '^#' .env | xargs)   # or use your shell's dotenv
python -m nltk.downloader punkt_tab stopwords
uvicorn backend.app.main:app --reload --port 8000
```

Defaults: SQLite file `./aura.db`, storage in `./storage`, demo tokens accepted, heuristic AI provider unless `NVIDIA_API_KEY` is set. OCR needs the `tesseract` binary plus `pytesseract Pillow pdf2image` (optional).

Check: `curl localhost:8000/api/health`.

## Both together (http mode)

```bash
# terminal 1
uvicorn backend.app.main:app --reload --port 8000
# terminal 2
cd web
NEXT_PUBLIC_API_MODE=http NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api npm run dev
```

The backend's `CORS_ORIGINS` must include `http://localhost:3000` (the default).

## Environment variables

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_MODE` | web | `mock` | `mock` or `http` |
| `NEXT_PUBLIC_API_BASE_URL` | web | `/api` | API base |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | empty | Optional real sign-in (public values) |
| `DATABASE_URL` | backend | `sqlite:///./aura.db` | Database |
| `CORS_ORIGINS` | backend | `http://localhost:3000` | Allowed origins |
| `ALLOW_DEMO_AUTH` | backend | `false` | `demo.<id>` tokens. `make dev`, `scripts/dev.sh` and `make test` set it to `true`; running uvicorn by hand needs `ALLOW_DEMO_AUTH=true`. The app will not start with it on while `SUPABASE_JWT_SECRET` is set (unless `ALLOW_DEMO_AUTH_IN_PROD=true`) |
| `SUPABASE_JWT_SECRET` | backend | empty | Verify Supabase JWTs |
| `SEED_DEMO_SUBJECT` | backend | `true` | Seed subject for new users |
| `STORAGE_DIR` | backend | `./storage` | Upload directory |
| `WORKERS` | backend | `2` | Processing threads |
| `AI_PROVIDER` | backend | `auto` | `auto`, `nim`, `heuristic` |
| `NVIDIA_API_KEY` | backend, research | empty | NVIDIA NIM key. Server side only |
| `IMAGE_SIGNING_SECRET` | backend | random (dev tooling: `dev-insecure-signing-secret`) | Signs source image URLs; a random value breaks old URLs on restart |
| `MAX_REQUEST_BYTES`, `PROCESSING_TIMEOUT_S` | backend | 200 MB, 300 s | Request size cap, per-file processing budget |

Never commit `.env`.
