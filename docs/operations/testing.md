# Testing

| Layer | Tool | Location | Run | Covers |
|---|---|---|---|---|
| Frontend unit | Vitest (+ Testing Library) | `web/tests/unit` | `cd web && npm test` | Learning rules, plan builder, limits, mock handlers (subjects, files, processing, quiz, written, plan, ask), components (BloomBar, DropZone, quiz keyboard, ...) |
| Frontend e2e | Playwright | `web/tests/e2e` | `cd web && npm run e2e` | Golden path in mock mode: sign in, create subject, upload, topics appear, quiz, misconception, plan; reload mid-quiz resume; signed-out redirect; accessibility checks (axe WCAG 2 A/AA in light and dark, 375 px no-horizontal-scroll) (axe, WCAG 2 A/AA, light and dark, plus a 375 px no-horizontal-scroll check) |
| Library | pytest | `aura_core/tests` | `python -m pytest aura_core/tests` | DOCX, PPTX, TXT extraction, file-type detection; OCR (skipped without tesseract) |
| Backend | pytest + TestClient | `backend/tests` | `python -m pytest backend/tests` | Learning rules (same cases as the TS tests), every router, auth (demo and JWT), limits, idempotency, 207/429, processing stages, deletion, heuristic provider |
| Research | pytest + hypothesis | `research/pipeline_v1/tests` | `python -m pytest research/pipeline_v1/tests` | v1 pipeline properties. Needs torch/transformers for the summariser and question generator tests, and NLTK `punkt_tab` for the notes test |

## Review focus (from the frontend plan)

1. Reloading mid-quiz resumes on the same unanswered question.
2. Double submit records the answer once and changes the level once.
3. Bad uploads give a friendly message per file; others still upload.
4. A subject with no topics yet shows a processing or all-failed state, never blank.
5. Signed-out access to `/app/...` redirects to `/login?next=<path>` and returns after sign-in.

Each applies to both the mock and the real backend; backend tests mirror the mock's.

## Parity rule

The mock and the backend implement one contract. When a handler behaviour changes, change both and keep the paired tests in step.
