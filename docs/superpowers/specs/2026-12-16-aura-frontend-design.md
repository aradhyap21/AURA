# AURA: New Web Frontend Design

**Date:** 2026-12-16
**Status:** Draft, awaiting approval
**Scope of this project:** the Next.js frontend, built against a **mock API** (§5.1). The real backend is a separate, later design.
**Mockups:** `docs/superpowers/specs/aura-frontend-mockups/` (01 visual direction, 02 quiz, 03 upload and topic page, 04 landing page). Open them in a browser. They are the visual reference for this document.

---

## 1. Intent

AURA turns a student's own course material into a prioritised, self-testing revision session.

**Who it's for:** college students doing **last-minute exam prep** (the night before, or a few days out), mostly **on a laptop**, working from their own lecture PDFs, slides, documents, text files, scanned pages and photos of notes.

**Why a new frontend:** the old Streamlit UI (removed in commit "Remove Streamlit frontend ahead of redesign") was a demo. It had broken interactions, kept no data between visits, had no accounts, and hid the project's strongest ideas: topic priority, Bloom progression and misconception detection. The new site must be good enough that students **choose AURA over notes/PYQ sites such as thehelpers.tech**, and it must work for **any college, degree, course or syllabus**.

**The core promise, in one line:** *"Your notes, turned into what to study tonight."*

**Success looks like:** a student uploads a subject, sees within minutes which topics matter most, quizzes themselves up the Bloom levels, fixes the weak ones, and walks into the exam knowing where they stand.

---

## 2. Goals, non-goals, anti-goals

### Goals
1. **Whole-subject ingestion.** A student creates a *subject* and uploads many files to it, which are combined into one ranked topic list. Supported: PDF, PPT/PPTX, DOC/DOCX, TXT, JPG/PNG, including scanned PDFs and images.
2. **Images are first-class.** Text in images is read with OCR. Diagrams and charts are described by a vision model. The original slide or image stays linked to its topic and is shown beside the notes.
3. **Automatic exam priority.** Topics are ranked High / Medium / Low. Optional **past papers** push frequently asked topics up. An optional **syllabus** groups topics into the student's units and flags syllabus topics with no material.
4. **Bloom's taxonomy is mandatory and visible.** Every question has a Bloom level. Progress is shown as a Bloom level per topic, not as a percentage.
5. **Quiz = MCQ + confidence tap**, plus an **optional written question** for Evaluate/Create. Confident wrong answers are flagged as **misconceptions**.
6. **Placement test** lets a student skip levels they already know.
7. **Revise weak topics** flow and a **time-boxed "tonight's plan"** built from the exam date and hours available.
8. **Hosted, multi-user, with login.** Each student's subjects and progress are private to them.
9. **Paper & Ink light theme, with Night Desk as dark mode.**

### Non-goals (not in the first version)
- Concept map / flowchart (the old feature). Dropped.
- Sharing subjects with classmates or groups.
- A college / semester / subject catalogue to browse.
- Native mobile apps. The site is laptop-first and only needs to *work* on phones.
- Payments or premium tiers.
- Running BART in the live product (see §6, Constraints).

### Anti-goals (failure even if it "works")
- **Fake social proof.** No invented testimonials, student counts or ratings anywhere.
- **Looking like a clone of thehelpers.tech.** Borrow the calm, generous feel, but not its mascot, wording or violet identity.
- **A quiz that rewards lucky guesses.** Advancing a level always requires the answer to be correct *and* confident.
- **Losing a student's work.** Answers, progress and generated material must persist. Reloading or clicking around must never wipe results, which was the old app's main bug.
- **Blocking the student on processing.** They must be able to start on finished topics while other files are still processing.
- **A leaked API key.** The NVIDIA NIM key currently hard-coded in `gemini_enhancer.py`, `question_service.py`, `notes_service.py` and `topic_enhancer.py` must be revoked and moved to server-side configuration before launch.

---

## 3. Approaches considered

| | A. Next.js + Tailwind + shadcn/ui | B. React (Vite) SPA + Tailwind | C. SvelteKit |
|---|---|---|---|
| Public/SEO pages | Server-rendered, so the landing page is indexable | Weak without extra work | Good |
| App screens | Good | Good, the simplest option | Good |
| Hosting | Vercel (free tier) | Any static host | Vercel/Netlify |
| Ecosystem and hiring | Largest | Large | Smaller |

**Chosen: A. Next.js (App Router, TypeScript) + Tailwind CSS + shadcn/ui.** Competing for students means the landing page must rank in search, and A handles that with no extra work while staying strong for the app screens.

**Supporting services (my recommendation, accepted alongside A):** **Supabase** for authentication (Google + email/password), the Postgres database and file storage. The existing **FastAPI** backend does the processing and AI work.

---

## 4. Decided design

### 4.1 Visual system: "Paper & Ink" (light) + "Night Desk" (dark)

Reference: mockup 01 (A is light, B is dark), mockups 02 to 04.

| Token | Paper & Ink (light) | Night Desk (dark) |
|---|---|---|
| Background | `#FAF7F0` | `#0D1015` |
| Card | `#FFFDF8` | `#151A22` |
| Ink / text | `#1B1A17` | `#ECEFF4` |
| Muted text | `#6E6A60` | `#8B94A5` |
| Line / border | `#E7E1D3` | `#232A36` |
| Chip / track | `#EFE9DB` | `#1E2530` |
| Accent | `#0E7C66` (deep green) | `#C8F45A` (lime) |
| Text on accent | `#FFFFFF` | `#10140A` |
| Priority / past-paper highlight | `#B4530A` on `#FBEBD3` | `#FFB86B` on `#2B2117` |
| Bad / misconception | `#C2412D` on `#FBE4DE` | `#FF7A6B` on `#2D1A19` |

- **Type:** Fraunces (serif) for display headings in light mode, with *italic accent words* in the accent colour. Inter for body text and UI. Dark mode uses Inter or Space Grotesk for headings (as in mockup 01-B).
- **Shape:** rounded cards (12 to 16 px radius), pill buttons, thin warm borders, soft shadows, generous whitespace.
- **Theme behaviour:** the first visit follows the OS setting (`prefers-color-scheme`). A sun/moon toggle in the header overrides it, and the choice is remembered per user.
- **Accessibility:** WCAG AA contrast in both themes. Full keyboard operation. Visible focus states. Bloom bars and status colours always come with a text label, so nothing relies on colour alone.

### 4.2 Information architecture

```
Landing (public) ──► Sign in / Sign up ──► My subjects
                                              ├─ New subject (upload + processing)
                                              ├─ Subject page  ← home of a subject
                                              │    ├─ Topic page
                                              │    │    ├─ Placement test
                                              │    │    └─ Quiz (MCQ + confidence → optional written)
                                              │    ├─ Revise weak topics
                                              │    └─ Tonight's plan
                                              └─ Settings (theme, account, delete data)
```

### 4.3 Screens

**Landing page** (mockup 04). Hero: "Your notes, turned into *what to study tonight.*", with a visual of files becoming a ranked topic list, a primary call to action ("Upload your notes: it's free"), and supported-format chips. Then these sections: How it works (3 steps) → Built on Bloom's taxonomy (staircase) → Why AURA (comparison vs "typical notes & PYQ sites", with no competitor named) → Any course → closing call to action → footer. The copy in the mockup is a draft. No testimonials or user numbers.

**Sign in / Sign up.** Google one-click plus email/password. After the first sign-in, the student lands in My subjects with an empty state that prompts "Add your first subject".

**My subjects.** A card per subject showing the name, an exam countdown, topic status counts (strong / weak / not tested) and the next suggested action (e.g. "3 weak topics"). Subjects are sorted by nearest exam date. There's also a "New subject" button.

**New subject** (mockup 03, screen 1).
- Fields: subject name (required), exam date (optional but encouraged), exam type (optional free text).
- One drop zone. Each file is tagged as **Study material** (default), **Past paper** or **Syllabus**. The student can change the tag per file.
- Limits: 50 MB per file. Accepted types: PDF, PPT, PPTX, DOC, DOCX, TXT, JPG, PNG.
- A processing panel shows **per-file status** with the current stage (Extracting / OCR / Reading diagrams / Done / Failed) and progress counts ("Reading diagrams 18 of 26").
- Processing runs in the background. The student may close the tab, and an email is sent when the subject is ready. **Topics appear as soon as the first files finish.**
- A failed file shows a plain-language reason and a retry option. It never fails the whole subject.

**Subject page** (mockup 01-A).
- Header: breadcrumb, exam countdown pill, avatar and theme toggle.
- Headline ("Start with what's *most likely* to come."), the count of topics found, and chips summarising the uploaded files (decks, PDFs, past papers, syllabus).
- **Topic list grouped by priority** (High → Medium → Low). Each row shows the title, an optional *Misconception* badge, "In N of your files · asked in N past papers", a **6-segment Bloom bar** with the label "At *Level* · next *Level*" (or "Not tested yet"), and an action button (Start / Quiz me / Review).
- Optional view: group by **syllabus unit** when a syllabus was uploaded. Syllabus topics with no material are listed as "No material found".
- Right column: **Tonight's plan** card and **Needs work** card (weak topics plus the reason, e.g. "Misconception", "Stuck at Remember"), with "Revise weak topics (N)".

**Topic page** (mockup 03, screen 2).
- Tags: priority, past-paper count, unit, number of files the topic appears in.
- Tabs: **Exam notes** (default) · **Key definitions** · **Past-paper questions** · **Ask AURA**.
  - *Exam notes:* a short "30-second version" in bullets. Each bullet carries a **source reference chip** ("L3 · s14") that opens that slide or page in the right-hand panel. Then must-know definitions and formulas, and a **"How it's usually asked"** callout derived from past papers (only shown when past papers exist).
  - *Past-paper questions:* the actual questions from uploaded past papers that map to this topic.
  - *Ask AURA:* chat scoped to this topic's material (this replaces the old Smart Q&A page). It keeps the old "strict: only from my notes" vs "general knowledge allowed" toggle, and labels each answer with its source.
- Right column: **"From your slides"**, a viewer for the original slides/images linked to this topic, with AURA's diagram description shown as a caption, and a thumbnail strip. Then a **Your level** card with the Bloom bar, a misconception note, the primary button "Quiz me: continue at *Level*", and a secondary "Placement test" button (only until the topic has been quizzed).

**Quiz** (mockup 02). Full-width focus mode: exit (×), topic name, progress bar, "4 / 10".
- **Bloom ladder** across the top (6 pills: done / current / upcoming).
- Question in large type, then 4 options (A–D).
- **Confidence tap** 1–5 (Guessing / Unsure / Fairly / Sure / Certain). **Check answer is disabled until both an option and a confidence are chosen.**
- Keyboard: A–D to choose, 1–5 for confidence, Enter to submit or continue.
- **Feedback after every question:** the correct option is marked, the student's own wrong option is marked with their confidence, there's a short explanation, and a **source link to the slide/page** it came from.
- A **misconception** (wrong with confidence ≥ 4) gets a distinct red callout, is added to Needs work, and the next question stays at the same level.
- End of quiz: a summary showing the level reached, misconceptions found, and the next step (continue / revise / back to subject). At Evaluate, the **optional written question** is offered (mockup 02, screen 3). It has a "Skip for now" option. AI marks it against the student's material and returns a score plus feedback.

**Placement test.** Offered the first time a topic is opened ("Know this already? Take a 2-minute placement test."). It asks 4 questions, one each at Remember, Understand, Apply and Analyze, using the same MCQ + confidence UI. The student starts at the **highest level passed without a gap**. A confident wrong answer still flags a misconception.

**Revise weak topics.** Goes through the Needs work list one topic at a time. Each topic gets a targeted explanation of the specific misconception or gap (built on `remediation_service.generate_remediation_path`), then a short re-quiz at the level where the student was stuck. Topics leave the list once they're no longer weak.

**Tonight's plan.** The student enters the hours available (default: whatever is left today, capped at a sensible maximum). AURA orders the topics with **weak + high priority first, then not-tested high priority, then the rest**, and splits the time into steps (e.g. "35 min · CPU Scheduling: fix misconception"). Steps can be ticked off or reordered. The plan updates as quiz results come in.

**Settings.** Theme (System / Light / Dark), name and email, sign out, **delete a subject**, **delete account** (removes all files and data).

### 4.4 Learning rules (these drive the UI)

- **Bloom levels (6):** Remember, Understand, Apply, Analyze, Evaluate, Create. *(The existing `adaptive_engine.py` merges Evaluate/Create into one level 5. It must be extended to 6.)*
- **MCQs cover levels 1 to 4.** Written questions cover levels 5 and 6.
- **Moving up:** 2 consecutive answers at the current level that are correct **and** confident (confidence ≥ 3) move the student up one level.
- **Moving down:** 2 consecutive wrong answers at a level move the student down one level (never below Remember).
- **Misconception:** wrong with confidence ≥ 4 (as in `adaptive_engine.is_misconception`).
- **Topic status:** *Not tested* (no answers yet) · *Weak* (at Remember/Understand, **or** has an unresolved misconception) · *In progress* (Apply) · *Strong* (Analyze or above, with no unresolved misconception). A misconception counts as resolved once the student answers a later question on the same topic correctly and confidently.
- **Quiz length:** 10 questions by default.
- **Reaching Evaluate and Create** *(design call)*: once a student moves up from Analyze (2 correct + confident in a row), they reach Evaluate, and the quiz-end screen offers the written question. A written answer scoring **≥ 70%** (AI-marked) passes that level and moves the student up (Evaluate → Create → complete). A lower score keeps them at that level, with feedback. Written questions have no confidence tap.
- **Placement test pass** *(design call)*: a placement question is "passed" only if it is correct **and** confidence ≥ 3. Placing directly at Analyze is allowed and makes the topic *Strong* immediately. That's intended: it's the point of letting strong students skip.

### 4.5 Topics that change after studying has started *(design calls)*

- Students **can add files to an existing subject at any time** (an "Add files" button on the subject page uses the same drop zone and processing panel).
- When new files are merged in, existing topics **keep their identity and progress**. New material is attached to the closest existing topic, and only clearly new material creates a new topic. Topics are never silently deleted. If a topic loses all its sources (e.g. a file is removed), it's archived along with its progress.
- Re-ranking after new files must not reorder the list under the student's cursor. Show a small "Ranking updated · refresh" notice instead.

### 4.6 Question generation and latency *(design calls)*

- Questions are generated **in the background per topic and level** as a small pool (e.g. 6 per level for levels 1 to 4) once a topic's notes are ready. The pool is topped up as it's used. The quiz therefore feels instant.
- If a pool is empty when the student clicks Quiz me, show a short "Preparing your questions…" state (a few seconds) rather than blocking the topic.
- Placement questions are drawn from the same pools.
- Written questions and Ask AURA are generated live, and streamed where possible.

---

## 5. What the frontend needs from the backend (API contract)

The current backend has only `POST /api/v1/analyze` (single file → topics). Everything else in the old app was called directly from Streamlit. The frontend needs the following from FastAPI (authenticated with the Supabase JWT). Names are indicative; the builder may refine them.

| Need | Endpoint (indicative) |
|---|---|
| Subject CRUD | `GET/POST /subjects`, `GET/PATCH/DELETE /subjects/{id}` |
| Upload files to a subject (with a role: material / past_paper / syllabus) | `POST /subjects/{id}/files` (or direct upload to Supabase Storage, then register) |
| Processing status per file | `GET /subjects/{id}/files` (polling every few seconds is acceptable; realtime is optional) |
| Ranked topics for a subject | `GET /subjects/{id}/topics` |
| Topic detail: notes, definitions, "how it's asked", sources, past-paper questions | `GET /topics/{id}` |
| Source asset (slide image / page render + diagram description) | `GET /sources/{id}` |
| Start quiz / placement test, get next question | `POST /topics/{id}/quiz`, `GET /quizzes/{id}/next` |
| Submit answer (option + confidence) → result, explanation, source, new level, misconception flag | `POST /quizzes/{id}/answers` |
| Written question + AI marking | `POST /topics/{id}/written`, `POST /written/{id}/answer` |
| Remediation for a weak topic | `GET /topics/{id}/remediation` |
| Tonight's plan | `POST /subjects/{id}/plan` (hours) → steps; `PATCH` to tick or reorder |
| Ask AURA (topic-scoped chat) | `POST /topics/{id}/ask` (streaming preferred) |
| Account deletion | `DELETE /me` |

**Pipeline work implied** (backend, required before launch, but outside this frontend design):
- Multi-file merge into one topic list per subject. Today `parse_topics` runs on a single text.
- Keep the **source location** (file, page/slide) for every topic, note and question.
- OCR for images and scanned pages (`utils/extractor.extract_pdf_ocr` already exists for PDFs; extend it to PPTX images, JPG and PNG).
- A vision model on NVIDIA NIM for diagram descriptions.
- Past-paper parsing → question-to-topic mapping → priority boost.
- Syllabus parsing → units → gap detection.
- A background job queue with per-file stage and progress.
- TXT support in `detect_file_type` / `extract_full_text`.
- Six Bloom levels, and generating questions *from the student's material* with a source reference.

**Data access** *(design call)*: the browser uses Supabase **only for sign-in and file upload to private storage**. All reads and writes of app data go through FastAPI, which owns the database schema and migrations. Row-level security is still enabled on every table as a second line of defence.

### 5.1 Mock API (in scope)

This project builds the frontend against a **mock API**, not the real backend.
- The mock implements every endpoint in the table above with the same request and response shapes, behind one typed API client. Switching to the real FastAPI later means changing a base URL or config, not the screens.
- It ships with realistic seed data. At minimum, one complete subject ("Operating Systems": ~18 topics across priorities, sources with slide images and diagram captions, past-paper questions, a syllabus with units, and question pools for levels 1 to 4).
- It simulates the parts that matter for UX: processing that advances over time (per-file stages, including one failure), quiz level changes and misconceptions following §4.4, written-answer marking, the plan, and streamed Ask AURA replies (canned).
- Data persists for the session per user, so state survives reloads.
- Sign-in uses real Supabase Auth if it's configured, with a local "demo login" fallback so the site runs with no external accounts.
- The quiz, placement and status rules in §4.4 live in **one shared, unit-tested module**, so the later backend can port the exact same rules.

### 5.2 Usage limits (agreed)

| Limit | Value |
|---|---|
| Subjects per student | 10 |
| Files per subject | 30 |
| Pages/slides per subject | 300 |
| File size | 50 MB |
| Ask AURA messages per day | 50 *(design call; adjustable)* |

The UI shows the student's usage near each limit (e.g. "27 / 30 files"). Hitting a limit gives a clear, friendly message, never a raw error. The mock API enforces these limits so the messages can be built and tested.

---

## 6. Constraints

- **Hosted, many concurrent students.** Processing must be asynchronous and must never block a web request.
- **BART is not used in the live product.** It needs significant memory or a GPU for every user. Summaries and notes come from Llama 3.1 via NVIDIA NIM. BART stays in the repository as the research/evaluation component (`train_bart.py`, `evaluate_models.py`).
- **Cost and latency of the vision model:** one API call per image. A diagram-heavy deck takes noticeably longer, which is why per-file progress is required.
- **Privacy:** files and progress are visible only to their owner (Supabase row-level security plus private storage buckets). Deleting a subject or account removes the files from storage.
- **Secrets:** no API keys in client code or in the repository. The NIM key lives only on the server.
- **Laptop-first** at 1280 px and wider. It must stay usable down to phone width: single column, with the side panels stacked below.

---

## 7. Left to the builder

- Exact project layout and folder structure, and whether the Next.js app lives in `web/` within this repo (suggested) or in a separate repo.
- Component library details beyond shadcn/ui, icons (e.g. Lucide), and animation (subtle only).
- State and data fetching approach (e.g. TanStack Query or server components).
- Polling vs Supabase Realtime for processing status.
- Final landing-page copy (the mockup copy is a starting point).
- Empty, loading and error states for every screen, styled in the same system.
- Analytics (privacy-respecting, optional).
