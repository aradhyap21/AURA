# Testing

| Layer | Tool | Location | Run | Covers |
|---|---|---|---|---|
| Frontend unit | Vitest (+ Testing Library) | `web/tests/unit` | `cd web && npm test` | Learning rules, plan builder, limits, mock handlers (subjects, files, processing, quiz, written, plan, ask), components (BloomBar, DropZone, quiz keyboard, ...) |
| Frontend e2e | Playwright | `web/tests/e2e` | `cd web && npm run e2e` | Golden path in mock mode: sign in, create subject, upload, topics appear, quiz, misconception, plan; reload mid-quiz resume; signed-out redirect; accessibility checks (axe WCAG 2 A/AA, and a 375 px no-horizontal-scroll check, both in light and dark); slide image loads |
| Frontend e2e (http) | Playwright, project `http` | `web/tests/e2e` (same specs) | `cd web && npm run e2e:http` | The same specs against the real backend: Playwright starts uvicorn (fresh `.tmp-e2e.db`, demo auth, heuristic AI) and `next start` built in http mode. Also checks the slide image is served from the API origin |
| Contract | Vitest (node) | `web/tests/contract` | `AURA_BACKEND_URL=http://localhost:8000 npm run test:contract` | Every `api` client method against a live backend, response key sets checked against `types.ts`. Skipped when `AURA_BACKEND_URL` is unset |
| Library | pytest | `aura_core/tests` | `python -m pytest aura_core/tests` | DOCX, PPTX, TXT extraction, file-type detection; OCR (skipped without tesseract) |
| Backend | pytest + TestClient | `backend/tests` | `python -m pytest backend/tests` | Learning rules (same cases as the TS tests), every router, auth (demo and JWT), limits, idempotency, 207/429, processing stages, deletion, heuristic provider |
| Research | pytest + hypothesis | `research/pipeline_v1/tests` | `python -m pytest research/pipeline_v1/tests` | v1 pipeline properties. Needs torch/transformers for the summariser and question generator tests, and NLTK `punkt_tab` for the notes test |

## Running the contract test and e2e:http

```bash
# Contract test: start the backend first (repository root), then run the probe
ALLOW_DEMO_AUTH=true SEED_DEMO_SUBJECT=true AI_PROVIDER=heuristic IMAGE_SIGNING_SECRET=dev-insecure-signing-secret \
  CORS_ORIGINS=http://localhost:3000 DATABASE_URL=sqlite:///./.tmp-aura.db STORAGE_DIR=./.tmp-storage \
  uvicorn backend.app.main:app --port 8000 &
cd web && AURA_BACKEND_URL=http://localhost:8000 npm run test:contract

# e2e against the real backend: no servers to start, ports 3000 and 8000 must be free
cd web && npm run e2e:http
```

The contract test uses a random demo user per run, so it can be repeated on the same backend. Playwright never reuses running servers (`reuseExistingServer: false`); `npm run e2e` and `npm run e2e:http` each start what they need. Both e2e modes share one set of specs: there are no mock-only steps, because the backend seeds the same Operating Systems subject. Scratch files (`.tmp-*`) are gitignored.

## Review focus (from the frontend plan)

1. Reloading mid-quiz resumes on the same unanswered question.
2. Double submit records the answer once and changes the level once.
3. Bad uploads give a friendly message per file; others still upload.
4. A subject with no topics yet shows a processing or all-failed state, never blank.
5. Signed-out access to `/app/...` redirects to `/login?next=<path>` and returns after sign-in.

Each applies to both the mock and the real backend; backend tests mirror the mock's.

## Parity rule

The mock and the backend implement one contract. When a handler behaviour changes, change both and keep the paired tests in step.
