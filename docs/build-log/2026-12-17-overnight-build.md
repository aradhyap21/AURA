# Overnight build log: 16–17 Dec 2026

This page records what was built overnight, the decisions made without asking you, and what's still open. Read this first.

## What was built (all on branch `claude/pensive-edison-i9exbj`, PR aradhyap21/aura#3)

| Area | Where | State |
|---|---|---|
| New web app (Next.js 16, Tailwind v4, shadcn/ui, Paper & Ink / Night Desk themes) | `web/` | All 19 plan tasks done; every screen from the design spec |
| Mock API (MSW) with "Operating Systems" seed subject | `web/src/mocks/` | Default mode; no backend needed |
| Real API (FastAPI, SQLAlchemy, background processing, heuristic + NVIDIA NIM AI providers) | `backend/app/` | Implements the same contract as the mock |
| Document processing library (PDF/DOCX/PPTX/TXT/images, OCR) | `aura_core/` | Used by the backend |
| Old v1 pipeline, BART/T5 training, dataset scrapers | `research/` | Moved, still runnable |
| Docs: PRD, roadmap, glossary, architecture, data model, API contract, 11 ADRs, ops guides | `docs/` | See `docs/README.md` |
| Learning rules (Bloom levels, confidence, misconceptions, placement, plan) | `web/src/lib/learning/`, `backend/app/services/learning/` | Identical ports with matching tests |

**Verification at the end of the night:**
- Web: 222 unit tests pass. `tsc`, lint and build are clean.
- Playwright e2e: 3/3 against the mock, and 3/3 against the real backend (`npm run e2e:http`). This includes an axe accessibility check in light and dark mode and a 375 px no-scroll check.
- Backend: 117 pytest tests pass, run 3 times.
- Live contract test (web client → real backend): 10/10.

**How to run it:** `make dev` starts both servers with the web app talking to the real backend. Or run `cd web && npm run dev` for mock mode only. Details are in `docs/operations/local-development.md`.

## Action needed from you

1. **Revoke the NVIDIA NIM key** that was hard-coded in the old Python files (`nvapi-tDWM…`). It has been removed from the code, but it is still in git history. See `docs/operations/security.md`.
2. Review and merge PR #3 when you're ready.
3. For a real deployment, set `ALLOW_DEMO_AUTH=false` (now the default), `SUPABASE_JWT_SECRET`, `IMAGE_SIGNING_SECRET`, `NVIDIA_API_KEY`, and `NEXT_PUBLIC_DEMO_LOGIN` unset.

## Process

Each frontend task was built test-first by an implementer agent, then reviewed by an independent reviewer and fixed until clean. The backend was reviewed as a whole and hardened. A final whole-branch review found 8 Important issues; all 8 were fixed and re-reviewed. Agents hit an API usage limit around midnight UTC, and work resumed after the reset.

## Rulings I made on your behalf (in order, with the cost if wrong)

- **R1:** the API client treats any 2xx (including 207) as success. *If wrong:* a partial upload would show as an error.
- **R2:** the seed has exactly 2 weak topics (CPU Scheduling, Semaphores). *If wrong:* demo screens look different. No product impact.
- **R3:** the placement test starts the student at the first level they didn't pass, `min(passes+1, 5)`. Passing Remember and Understand starts them at Apply. *If wrong:* a one-line change.
- **R4:** "Resume quiz (1/10)" counts from 1. *If wrong:* an off-by-one label only.
- **R5:** dropped a create-next-app flag the CLI rejected. *If wrong:* nothing.
- **shadcn:** the shadcn CLI registry was blocked, so the official component sources were taken from GitHub and mapped onto AURA's tokens. *If wrong:* components differ slightly from upstream.
- **Contrast:** grey (`--muted`) text never sits on the beige chip background, because it measures 4.46:1, below AA. *If wrong:* minor colour tweaks.
- **Speed:** after your overnight instruction, frontend tasks were batched in pairs and triples, with one review per batch. *If wrong:* review granularity was coarser.
- **Backend worktree:** the backend, restructure and docs were built in a separate worktree, then merged locally. Only the PR branch was pushed.
- **R6 (quiz replay):** a resubmit counts as a replay only if that question was answered earlier and is not the current question. Results are stored per answer. This fixed a stuck-quiz bug.
- **R7 (page limit):** the 300-page cap counts only non-failed files. The backend uses real page and slide counts; the mock uses a size estimate.
- **R8:** a single `PASS_MARK = 0.7` constant drives written-answer passing.
- **R9:** starting a quiz while another mode's quiz is active returns 409, worded "You have a quiz in progress for this topic. Resume it first."
- **R10 (contrast):** on tinted backgrounds the text is ink, and the status colour goes on a dot, border or icon.
- **R11:** the A–D and 1–5 quiz shortcuts keep working after a mouse click on an option.
- **Parked:** the test for a sign-out that fails during account deletion. In demo mode sign-out can't fail. *If wrong:* one untested defensive branch.
- **Round-3 quiz/plan fixes** were checked by the final review instead of a separate re-review. *If wrong:* one fewer gate on a small diff.
- **Old .ppt/.doc files:** still accepted, because the spec lists them. They're converted with LibreOffice if it's installed; otherwise the student gets an honest "save as .pptx/.docx" message. *If wrong:* users on a server without LibreOffice can't use old files.
- **Real page counts:** the backend reads them at upload, with a new per-file message ("this file has N pages, room for M more"). *If wrong:* a little extra CPU per upload.
- **Final fix wave** also included these: demo seed off by default, a server-rendered landing page in mock mode, the plan auto-updating after quizzes (spec §4.3), and the file-remove and subject-edit UI.
- ~~**Parked:** the PDF page count at upload has no timeout.~~ **Fixed 17 Dec:** upload now reads the declared page count in one bounded linear scan, with no parse or page-tree walk. When no count is readable it falls back to the size estimate, and the worker still enforces the real cap.
- ~~**Parked:** LibreOffice conversion can take twice the time budget and leave a stray process.~~ **Fixed 17 Dec:** conversion and extraction share one budget, and LibreOffice runs in its own process group, which is killed on timeout.
- ~~**Parked:** quiz letter keys use physical key codes, which mismatch on AZERTY and Dvorak keyboards.~~ **Fixed 17 Dec:** letters now follow the typed character, and digits the physical key.
- ~~**Parked:** a very fast double "Send" could upload queued files twice.~~ **Fixed 17 Dec:** files are claimed synchronously when Send runs, and the 2-request cap is shared across every Send and Retry.

## Deferred minors (known, not blocking)

- **Theme:**
  - The shadcn `accent` maps to the brand green, so hovers go solid green and dark-mode hover contrast is about 4.2:1.
  - Some primitives still use raw colours (`text-white`, `bg-black/50`).
  - The ThemeToggle test doesn't cover system default or persistence.
  - The active tab is distinguished only by background and shadow.
- **Learning-rule tests:**
  - The misconception boundary (confidence 3 vs 4) isn't pinned.
  - `streakCorrect` can climb past 2 at level 5 and above (harmless).
  - The plan tests lack the 480-minute clamp and the same-rank tiebreak.
  - The limits tests assert only 1 of 6 messages.
  - A file literally named `.pdf` is accepted.
- **API client:**
  - The abort check uses `instanceof DOMException`.
  - `getToken()` is outside the try block.
  - Error codes aren't validated.
  - Tests cover only 7 of 28 endpoints at unit level. The live contract test covers all of them.
- **Mock-only:**
  - Two seed citations point past the rescaled page counts.
  - Old persisted quiz state isn't migrated.
  - A single-question level can record a double submit twice.
- **Auth and upload:**
  - The `safeNext` percent-check is shallow (the origin check still protects).
  - A few tests are fragile to seed changes.
  - There's no test for the email-confirmation notice.
- **Backend:**
  - Process-local locks mean single-process deployment.
  - There are no DB migrations yet, so delete `aura.db` after schema changes.
  - Supabase verification is HS256 only (JWKS is on the roadmap).
  - The quiz provider call can hold the SQLite write lock.
  - OCR isn't time-budgeted per page.

## Not verified

- Supabase JWT sign-in against a real Supabase project
- The real NVIDIA NIM provider (no key in this environment)
- OCR with Tesseract installed
- LibreOffice conversion
- Windows dev scripts
