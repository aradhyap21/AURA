# Backend design

The FastAPI backend in `backend/`. This document is the specification that the implementation follows exactly. Contract: [api/contract.md](../api/contract.md). Tables: [data-model.md](data-model.md). Rationale: ADRs [0004](../decisions/0004-supabase-for-auth-and-storage.md), [0005](../decisions/0005-fastapi-backend-sqlite-dev-postgres-prod.md), [0006](../decisions/0006-ai-provider-abstraction-nim-with-heuristic-fallback.md), [0008](../decisions/0008-six-bloom-levels-and-learning-rules.md).

## 1. Stack

FastAPI, SQLAlchemy 2.0 (sync) with the engine built from `DATABASE_URL` (default `sqlite:///./aura.db`; Postgres in production), pydantic v2 schemas mirroring `web/src/lib/api/types.ts` with **camelCase JSON aliases**, uvicorn. Settings via pydantic-settings.

## 2. Package layout

```
backend/
  requirements.txt
  app/
    main.py          app factory, CORS from CORS_ORIGINS, every router mounted under /api, error handlers
    config.py        pydantic-settings Settings (see env table)
    db.py            engine, SessionLocal, Base, create_all on startup
    models.py        SQLAlchemy models (data-model.md)
    schemas.py       pydantic models (camelCase aliases, populate_by_name)
    auth.py          bearer parsing, demo tokens, Supabase JWT verification, user get-or-create
    deps.py          get_db, current_user, provider, storage
    errors.py        ApiError(status, code, message, detail) and handlers -> {code,message,detail?}
    routers/         me, subjects, files, topics, quiz, written, plan, ask
    services/
      learning/      rules.py, plan.py, limits.py (faithful ports of the TS modules)
      processing/    pipeline.py (worker + merge), stages.py (extract, ocr, diagrams, topic build)
      ai/            base.py (interface), nim.py, heuristic.py
      storage.py     local file storage + page image rendering
    seed.py          demo seed subject (port of the web seed)
  tests/
```

## 3. Configuration

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./aura.db` | SQLAlchemy URL |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated origins |
| `ALLOW_DEMO_AUTH` | `false` | Accept `demo.<id>` tokens. Fails closed; dev tooling and tests set it true. Startup raises if it is true while `SUPABASE_JWT_SECRET` is set, unless `ALLOW_DEMO_AUTH_IN_PROD=true` |
| `SUPABASE_JWT_SECRET` | empty | HS256 secret for Supabase JWTs |
| `SEED_DEMO_SUBJECT` | `false` (dev.sh, make and tests set true) | Give new users the seeded demo subject |
| `STORAGE_DIR` | `./storage` | Root for uploaded files |
| `WORKERS` | `2` | Processing thread pool size |
| `AI_PROVIDER` | `auto` | `auto` (nim if key set), `nim`, `heuristic` |
| `NVIDIA_API_KEY` | empty | NIM key (server side only) |
| `IMAGE_SIGNING_SECRET` | random per process (logs a warning) | Signs source image URLs |
| `MAX_REQUEST_BYTES` | 200 MB | Larger `Content-Length` gets 413; JSON bodies are capped at 64 KB |
| `PROCESSING_TIMEOUT_S` | `300` | Time budget per file while reading it |
| `NIM_MODEL` | `meta/llama-3.1-8b-instruct` | Model |

## 4. Auth

`Authorization: Bearer <token>` on every endpoint except `GET /api/health`.

1. `demo.<id>` token: accepted only when `ALLOW_DEMO_AUTH=true`; the user id is `<id>` (validated `[A-Za-z0-9_-]{1,64}`).
2. Otherwise verify as a Supabase JWT: HS256 with `SUPABASE_JWT_SECRET`, `aud == "authenticated"`, `exp` enforced; `sub` is the user id.
3. Anything else, or a missing header, gives 401 `{code:"unauthorized"}`.

The user row is created on first sight (`email` taken from the JWT claim when present). A new user receives the demo seed subject only when `SEED_DEMO_SUBJECT=true`. Ownership is enforced everywhere: an id belonging to another user returns 404 `not_found`, never 403.

## 5. Storage

Local directory `STORAGE_DIR`, path `/{user}/{subject}/{file_id}-{name}` (name sanitised). Source images are rendered pages or slides: PDF pages via `pdfplumber` `page.to_image(resolution=110)` when available, saved as PNG next to the file; if rendering is unavailable there is no image and only the caption. They are served from `GET /api/sources/{id}/image` (owner only) and `Source.imageUrl` points there. Because `<img>` tags cannot send a Bearer header, `imageUrl` carries a short-lived signed token (`?t=<HMAC-SHA256 of source id + expiry>`, 1 hour, keyed by `IMAGE_SIGNING_SECRET`, default a random per-process value in dev); the image endpoint accepts either a valid Bearer or a valid `t`. Deleting a file, subject or user deletes the files from disk. The storage module is the only code that touches the disk, so Supabase Storage can replace it.

## 6. Processing

Upload stores the file and inserts a `files` row with `stage=queued`. An in-process `concurrent.futures.ThreadPoolExecutor` (`WORKERS`, default 2) runs, per file, updating `stage`, `progress` and `detail` after each step:

```
queued -> extracting -> ocr (only if scanned PDF or an image)
       -> diagrams (pptx images; only when an AI vision provider is configured, otherwise skipped)
       -> building topics (stage "diagrams" is reused while the subject's topics are rebuilt)
       -> done | failed
```

A file is `done` only after `rebuild_subject` has committed, so "done" always means its topics exist. If extraction worked but the rebuild raised, the file is `failed` ("We read this file but couldn't build topics. Retry.") with its extracted text kept, and `POST /files/{id}/retry` only rebuilds. On startup, a subject that has done material files but no topics gets a rebuild re-queued.

On startup, files left in a non-final stage (queued, extracting, ocr, diagrams) are re-queued, because the in-process pool loses jobs on restart. The pool, the per-subject rebuild locks and the `_TRIED` top-up cache live in one process: run a single uvicorn worker (or move jobs to an external queue and locks to the database before scaling out).

Failure never affects other files: `error` holds a plain-language reason ("We couldn't open this file. It may be damaged or password-protected."). `POST /files/{id}/retry` re-queues.

**Topic rebuild.** After each *material* file completes, the subject's topics are rebuilt: concatenate the text of all done material files, run `aura_core.topics.parse_topics`, then match the new topics to existing ones by normalised-title similarity (lower-case, punctuation stripped, `difflib` ratio >= 0.8, or one contains the other). Matched topics keep their ids and progress; only clearly new material creates new topics; topics with no remaining sources are archived, never deleted (spec 4.5). `rankingVersion` is bumped whenever a later file changes an existing topic list. Notes, definitions and question pools are generated in the background for new or changed topics.

**Past papers.** Text is split into questions by a numbering regex (`^\s*(Q\.?\s*)?\d+[.)]`); each question is mapped to the topic with the highest keyword overlap (minimum overlap threshold). Counts feed `pastPaperCount`, which boosts priority (a topic asked in >= 2 papers is raised one level; in >= 4, to High).

**Syllabus.** Units come from lines like `Unit N` / `Module N` (with the title after it); the lines that follow are syllabus topics. Each is assigned to the existing topic with highest keyword overlap, which also gets `unitId`. Syllabus lines with no match go to `missingSyllabusTopics`.

**Limits.** Enforced at upload: type, 50 MB, 30 files, 300 pages (page counts from the extractor or file size heuristic), and 10 subjects.

**Bounded parsing.** docx and pptx are zips: before parsing, the uncompressed sizes are summed and the file fails if the total is over 200 MB or the ratio is over 100:1. PDFs fail when the page count is over 300 (read before any page is parsed); scanned PDFs over 100 pages are not OCR'd. Every file has a time budget (`PROCESSING_TIMEOUT_S`, default 300 s) checked between pages, slides and paragraph batches. These failures say "This file is too large or complex to read." Text cleaning removes control characters only, so accented and non-Latin text survives.

## 7. AI provider interface

```python
class AIProvider(Protocol):
    def generate_notes(self, topic_text: str) -> NotesResult            # notes, definitions, how_its_asked
    def generate_mcqs(self, topic_text: str, level: int, n: int) -> list[McqItem]
    def generate_written(self, topic_text: str, level: int) -> WrittenItem
    def mark_written(self, prompt: str, text: str, reference: str) -> tuple[float, str]   # score 0..1, feedback
    def answer(self, question: str, context: str, strict: bool) -> Iterator[str]            # stream chunks
    def describe_image(self, data: bytes) -> str | None                                      # optional
```

- **NimProvider**: OpenAI SDK, `base_url=https://integrate.api.nvidia.com/v1`, model `meta/llama-3.1-8b-instruct`, key from `NVIDIA_API_KEY`. JSON-mode style prompts with defensive parsing (strip code fences, find the first JSON object, validate shape, retry once, then fall back to the heuristic result for that call).
- **HeuristicProvider** (no network): extractive notes (top TF-IDF sentences), definitions from "X is/are ..." sentences, cloze MCQs with distractors from other key terms, written prompts from templates, keyword-overlap marking, and Ask answering by retrieving the best sentences from the topic text.
- Selection: `AI_PROVIDER=auto|nim|heuristic`; `auto` uses NIM when a key is set.
- Question pools are generated per topic and level after processing (about 6 per level for levels 1 to 4, spec 4.6) and topped up on demand when a pool runs dry; if still empty the request waits briefly rather than failing.

## 8. Learning endpoints

Identical semantics to the mock ([plan tasks 5 and 6](../superpowers/plans/2026-12-16-aura-frontend.md)):

- **Rules** in `services/learning/rules.py` are a faithful port of `rules.ts` with the same test cases: `apply_mcq_answer` (two correct and confident up, two wrong down, confidence >= 4 and wrong is a misconception, resolved by a later confident correct answer), `apply_written_score` (>= 0.7 passes; level 5 to 6, level 6 complete), `placement_level`, `topic_status`.
- **Quiz mode**: `total=10`; current question drawn at `min(level, 4)`; finishes after 10 answers or when level reaches 5; `writtenAvailable = level >= 5 and not complete`.
- **Placement mode**: `total=4`, question i at level i+1; answers do not call `apply_mcq_answer`; on finish progress becomes `{level: placement_level(results), answered: 4, unresolvedMisconception: any misconception}`.
- **Answers (R6)**: a submit is a replay, and returns the stored result unchanged, only when its `questionId` was answered earlier and is not the current question; results are stored per answer (`quiz_answers.result_json`). Questions can repeat inside a session once the level's pool is used up, so `quiz_answers` has no unique key. A question that is neither current nor answered earlier returns 400 `invalid`. Selection prefers unseen questions, then cycles; with fewer than 3 unseen at a level `top_up_pool` asks the provider for more (attempted once per bank size).
- **One active quiz per topic (R9)**: starting returns the existing unfinished session of the same mode (200), 409 `invalid` for a different mode, 201 for a new one; `GET /topics/{id}/quizzes/active` returns it or 204.
- **Written**: `POST /topics/{id}/written` (201; also `GET /written/{id}` for reloads) returns 409 `invalid` unless level >= 5. Marking goes through `provider.mark_written(prompt, text, reference, keywords)`. The heuristic provider matches the frontend mock: keyword hits / total (case-insensitive substring), +0.1 for >= 60 words (cap 1), under 15 words scores 0 with the "Write a few more lines" feedback. With a NIM provider the AI mark is used; the heuristic mark is the fallback.
- **Plan**: `build_plan` port; `POST` replaces any earlier plan; `PATCH` requires step ids and `order` to match exactly (else 400).
- **Ask**: daily limit 50 per user per UTC date, 429 `limit_reached` beyond; streams chunks, header `X-Aura-Source` = `document` or `general` (`strict` is always `document`; non-strict is `general` when retrieval finds no overlap with the topic). The ask is counted with one conditional `UPDATE` before streaming. `app/clock.py` supplies the UTC day so tests can cross midnight.
- **Remediation**: seed topics keep their stored text (`topics.remediation_json`). A topic without one gets a template using the thresholds of `research/pipeline_v1/remediation_service.py` (mastery = (level-1)/5; critical if mastery < 0.4 or an unresolved misconception, weak if < 0.65, else moderate; steps from that file). `requizLevel` is the current level, `misconception` is the question text of the latest misconception answer when unresolved.
- **Limits** from `services/learning/limits.py` (same values and friendly messages).
- **Partial upload**: 207 when any file was rejected, 201 otherwise.

## 9. Errors

Every error body is `{"code": ..., "message": ..., "detail": ...?}` with `code` in `ApiErrorCode` (`unauthorized`, `not_found`, `limit_reached`, `invalid`, `server`). Status mapping in [contract.md](../api/contract.md). Unhandled exceptions return 500 `server` with the generic message and are logged, never leaked. FastAPI validation errors are converted to 400 `invalid`.

## 10. Deletion

`DELETE /api/me` removes all the user's rows (FK cascade from `users`) and the whole `/{user}` storage directory, then returns 204. Deleting a subject cascades to files (rows and disk), topics, quizzes and plans.

## 11. Testing

`backend/tests/` with pytest and FastAPI `TestClient` on an in-memory SQLite database, `AI_PROVIDER=heuristic`, and the worker run synchronously (a `WORKERS=0` test mode executes inline). Learning rules carry the same cases as the TS tests; handler tests mirror the mock's tests (limits, idempotency, 207, 429, deletion).

## 12. Deviations (B3)

- `quiz_answers` gained `position` and lost its `(session_id, question_id)` unique constraint (R6 cycling); `written_sessions` gained `progress_json` so a repeat submit returns the same result.
- `GET /written/{id}` was added so the written page survives a reload.
- `QuizSession.progress` in a response is the topic's live progress; the copy inside a stored `AnswerResult` is the snapshot from that answer.
- (Superseded by section 13: concurrent submits are now guarded.)

## 13. Concurrency and request limits (fix round 1)

**Threadpool routes.** Every route that touches the database or an AI provider is a plain `def`, so FastAPI runs it in its threadpool and a slow NIM call (40 s timeout, `max_retries=1`) never blocks the event loop. JSON bodies come in through the `JsonBody` dependency instead of `await request.json()`. Ask does its count and database reads in the route, then returns a `StreamingResponse` over a sync generator, which Starlette iterates in the threadpool.

**Guards against double work.**
- `quiz_answers` has `UNIQUE(session_id, position)`. `submit_answer` first runs `UPDATE quiz_sessions SET idx = idx + 1 WHERE id = :id AND idx = :expected AND current_question_id = :qid AND finished = false`. If no row changes (or SQLite reports a busy/stale write, or the unique key fires at commit), the request rolls back and replays the stored result (R6) or answers 400. Progress is applied once.
- `quiz_sessions` has a partial unique index on `(user_id, topic_id)` where `finished` is false. A parallel start that loses the race resumes the winner: same mode 200, other mode 409 (R9).
- The Ask limit stays one conditional `UPDATE ... WHERE count < cap`.
- SQLite runs with `journal_mode=WAL` and `busy_timeout=30000`. Databases created before this round do not get the new constraints (there are no migrations yet); delete the dev `aura.db`.

**Request limits.** ASGI middleware (`app/middleware.py`) answers 413 `{code:"invalid", message:"Upload too large."}` when `Content-Length`, or the bytes actually received, exceed `MAX_REQUEST_BYTES` (200 MB) or, for `application/json`, 64 KB. The upload route refuses more than 30 file parts per request while parsing. Ask `question` is capped at 2000 characters and written `text` at 10000 (400 `invalid`). Subject `name` is at most 120 characters, `examType` 40, `examDate` must be an ISO date or timestamp; file names are cut to 300 characters in the database and 120 in the stored path. A catch-all middleware sits inside CORS so even a 500 carries CORS headers.

**Single process.** The worker pool, rebuild locks and the question top-up cache are per process. Run one uvicorn worker; multi-process needs an external queue and database locks first.
