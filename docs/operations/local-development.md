# Local development

Prerequisites: Node 20+, Python 3.11+.

## Two ways to run the web app

| | Mock mode (default) | http mode |
|---|---|---|
| API | MSW in the browser, state in localStorage | The FastAPI backend |
| Needs | Node only | Node and Python |
| Env | `NEXT_PUBLIC_API_MODE=mock` (or unset) | `NEXT_PUBLIC_API_MODE=http`, `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api` |
| Use for | UI work, fast e2e | Anything that touches the contract, uploads, processing, images, streaming |

Both implement one contract (`web/src/lib/api/types.ts`), so every screen works the same in either mode.

## Mock mode (no backend)

```bash
cd web
npm install
npm run dev          # http://localhost:3000
```

MSW intercepts `/api/*`, state is kept per user in localStorage, and "Try the demo" needs no accounts. Reset by deleting the site data or using Settings, delete account.

## Backend

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r aura_core/requirements.txt -r backend/requirements.txt
cp .env.example .env            # optional: set NVIDIA_API_KEY
python -m nltk.downloader punkt_tab stopwords
ALLOW_DEMO_AUTH=true uvicorn backend.app.main:app --reload --port 8000
```

Run it from the repository root. Defaults: SQLite file `./aura.db`, storage in `./storage`, the Operating Systems demo subject seeded for each new user, heuristic AI provider unless `NVIDIA_API_KEY` is set. Demo auth is **off** unless `ALLOW_DEMO_AUTH=true`. OCR needs the `tesseract` binary plus `pytesseract Pillow pdf2image` (optional).

Check: `curl localhost:8000/api/health`.

## Both together (http mode)

One command from the repository root (Ctrl-C stops both servers):

```bash
make dev             # same as ./scripts/dev.sh
```

It starts uvicorn with `--reload` on port 8000 (demo auth on, demo subject seeded, fixed image-signing secret) and `next dev` on port 3000 with the http env. Open http://localhost:3000 and use "Try the demo" (the web sends `Bearer demo.demo-student`). Set `PYTHON=python3.12` to pick the interpreter.

By hand, in two terminals:

```bash
# terminal 1 (repository root)
ALLOW_DEMO_AUTH=true IMAGE_SIGNING_SECRET=dev-insecure-signing-secret uvicorn backend.app.main:app --reload --port 8000
# terminal 2
cd web
NEXT_PUBLIC_API_MODE=http NEXT_PUBLIC_DEMO_LOGIN=true NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api npm run dev
```

The backend's `CORS_ORIGINS` must include the web origin (default `http://localhost:3000`). Slide images: the backend returns `imageUrl` as `/api/sources/{id}/image?t=...`; the web resolves it against the API origin (`web/src/lib/api/url.ts`), see [decision 0011](../decisions/0011-http-mode-integration.md).

Supabase sign-in is optional; with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` set the web sends the Supabase access token, and the backend needs `SUPABASE_JWT_SECRET` (and `ALLOW_DEMO_AUTH` off). That path is not covered by automated tests.

## Environment variables

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_API_MODE` | web | `mock` | `mock` or `http` |
| `NEXT_PUBLIC_API_BASE_URL` | web | `/api` | API base. The default needs a reverse proxy forwarding `/api` to the backend; otherwise set the backend URL |
| `NEXT_PUBLIC_DEMO_LOGIN` | web | `false` | Show "Try the demo" in http mode (always shown in mock mode). `make dev`, `scripts/dev.sh` and `e2e:http` set `true` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web | empty | Optional real sign-in (public values) |
| `DATABASE_URL` | backend | `sqlite:///./aura.db` | Database |
| `CORS_ORIGINS` | backend | `http://localhost:3000` | Allowed origins |
| `ALLOW_DEMO_AUTH` | backend | `false` | `demo.<id>` tokens. `make dev`, `scripts/dev.sh` and `make test` set it to `true`; running uvicorn by hand needs `ALLOW_DEMO_AUTH=true`. The app will not start with it on while `SUPABASE_JWT_SECRET` is set (unless `ALLOW_DEMO_AUTH_IN_PROD=true`) |
| `SUPABASE_JWT_SECRET` | backend | empty | Verify Supabase JWTs |
| `SEED_DEMO_SUBJECT` | backend | `false` (make dev and dev.sh set true) | Seed subject for new users |
| `STORAGE_DIR` | backend | `./storage` | Upload directory |
| `WORKERS` | backend | `2` | Processing threads |
| `AI_PROVIDER` | backend | `auto` | `auto`, `nim`, `heuristic` |
| `NVIDIA_API_KEY` | backend, research | empty | NVIDIA NIM key. Server side only |
| `IMAGE_SIGNING_SECRET` | backend | random (dev tooling: `dev-insecure-signing-secret`) | Signs source image URLs; a random value breaks old URLs on restart |
| `MAX_REQUEST_BYTES`, `PROCESSING_TIMEOUT_S` | backend | 200 MB, 300 s | Request size cap, per-file processing budget |

Never commit `.env`.
