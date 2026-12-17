# Architecture overview

```mermaid
flowchart LR
  subgraph Browser
    W[Next.js app<br/>web/]
    M[MSW mock API<br/>mock mode only]
  end
  subgraph Server
    B[FastAPI backend<br/>backend/app]
    Wk[Worker thread pool<br/>processing pipeline]
    C[aura_core<br/>extraction, topics]
  end
  DB[(SQL database<br/>SQLite dev / Postgres prod)]
  FS[(File storage<br/>local dir / Supabase Storage)]
  AI[AI provider<br/>NVIDIA NIM or heuristic]
  S[Supabase Auth]
  W -- "mock mode" --> M
  W -- "http mode: Bearer JWT, /api" --> B
  W -. sign-in .-> S
  B --> DB
  B --> FS
  B --> Wk
  Wk --> C
  Wk --> AI
  B --> AI
  B -. verify JWT .-> S
```

```
 Browser (web/)                      Server
 +--------------------+   /api    +-------------------------------+
 | Next.js App Router |---------->| FastAPI  (routers under /api)  |
 | React Query client |  Bearer   |   auth -> deps -> routers      |
 | learning rules (TS)|           |   services/learning (Py port)  |
 +--------------------+           |   services/processing (worker) |
   |  mock mode: MSW intercepts   |   services/ai (NIM|heuristic)  |
   |  the same /api paths         +----+-----------+---------------+
                                       |           |
                                  SQLAlchemy    storage dir
                                  (SQLite/PG)   /{user}/{subject}/...
```

## Components

| Component | Responsibility |
|---|---|
| `web/` | All UI. Talks only to `/api` through one typed client. Uses Supabase only for sign-in (and optionally file upload to private storage in prod) |
| `backend/app/` | Owns the database schema, auth, learning endpoints, processing orchestration and AI calls ([design](backend-design.md)) |
| `aura_core/` | Pure document-processing library: text extraction (PDF, DOCX, PPTX, TXT, OCR) and semantic topic ranking. No web or DB dependency |
| AI provider | `NimProvider` (NVIDIA NIM, Llama 3.1 8B) or `HeuristicProvider` (offline, extractive) behind one interface ([ADR 0006](../decisions/0006-ai-provider-abstraction-nim-with-heuristic-fallback.md)) |
| `research/` | v1 pipeline, BART/T5 training and evaluation. Not deployed ([ADR 0007](../decisions/0007-no-bart-in-live-product.md)) |

## Two modes for the frontend

| Mode | How | Use |
|---|---|---|
| Mock | `NEXT_PUBLIC_API_MODE=mock` (default in dev): MSW service worker answers `/api/*` from per-user localStorage state with a seeded "Operating Systems" subject | UI development, demos, e2e tests; no accounts needed |
| HTTP | `NEXT_PUBLIC_API_MODE=http` with `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api` | Real backend; identical request and response shapes |

Switching is configuration, not code ([ADR 0003](../decisions/0003-mock-api-with-msw-first.md)).

## Key flows

**Upload and processing**

```
POST /api/subjects/{id}/files (multipart)
  -> validate type/size/count/pages  (rejections returned, 207 if partial)
  -> store file, insert files row stage=queued
  -> submit to ThreadPoolExecutor
worker: queued -> extracting -> ocr? -> diagrams? -> done | failed
  (updates stage/progress/detail in DB after each step)
after a material file is done:
  merge text of all done material files -> aura_core.topics.parse_topics
  match to existing topics by normalised title (keep ids + progress)
  bump rankingVersion; (re)generate notes and question pools in background
client polls GET /subjects/{id}/files every few seconds
```

**Answering a question**

```
POST /api/quizzes/{id}/answers {questionId, optionIndex, confidence}
  -> idempotent on questionId
  -> learning.rules.apply_mcq_answer -> new TopicProgress, misconception flag
  -> persist answer + topic_progress, advance quiz (finish at total or level 5)
  -> AnswerResult {record, correctIndex, explanation, source, progress, levelChanged, session}
```

**Ask AURA** streams plain text chunks (`text/plain`, chunked); header `X-Aura-Source: document|general`.

## Environments

| Env | DB | Storage | Auth | AI |
|---|---|---|---|---|
| Local dev | SQLite file | `./storage` | demo tokens | heuristic (or NIM with key) |
| Production | Postgres | local volume or Supabase Storage | Supabase JWT | NIM |
