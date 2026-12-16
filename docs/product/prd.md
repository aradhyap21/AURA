# Product Requirements: AURA

Status: approved design (2026-12-16). Source of truth for detail: [design spec](../superpowers/specs/2026-12-16-aura-frontend-design.md).

## 1. Problem

Students preparing for exams the night before, or a few days out, have a pile of lecture PDFs, slides, scans and photos and no idea what to study first. Existing notes and past-paper sites are generic: they are not about *this* student's course, do not test understanding, and do not say where the student stands. Passive re-reading is the least effective strategy, yet it is what most people do.

**Promise:** "Your notes, turned into what to study tonight."

## 2. Target users

College students at **any college, degree, course or syllabus**, doing last-minute exam prep, mostly on a laptop, working from their own material.

Personas:

- **Riya, 3rd-year CS, exam in 36 hours.** Has 14 lecture decks and 2 past papers. Needs to know the 8 topics most likely to come, and which she is weak at. Wants a plan for tonight.
- **Arjun, mechanical engineering, scanned handwritten notes.** Material is photos and scanned PDFs. Needs OCR to work and diagrams to stay attached to their topic.
- **Meera, confident, exam in 5 days.** Already knows half the subject. Needs to skip what she knows (placement test) and find hidden misconceptions.

## 3. Goals, non-goals, anti-goals

**Goals**
1. Whole-subject ingestion: many files (PDF, PPT/PPTX, DOC/DOCX, TXT, JPG/PNG, scanned) combined into one ranked topic list.
2. Images are first-class: OCR for text, vision description for diagrams, the original slide kept beside its topic.
3. Automatic exam priority (High/Medium/Low), boosted by past papers; syllabus units and gap detection.
4. Bloom's taxonomy visible everywhere: progress is a Bloom level per topic, not a percentage.
5. Quiz = MCQ + confidence tap; optional written question for Evaluate and Create; confident wrong answers flagged as misconceptions.
6. Placement test, revise-weak-topics flow, time-boxed plan for tonight.
7. Hosted, multi-user, private per student, with login.
8. Light theme "Paper & Ink", dark theme "Night Desk".

**Non-goals (first version):** concept map, sharing with classmates, a course catalogue, native apps, payments, running BART in the live product.

**Anti-goals (failure even if it works):** fake social proof (no invented testimonials, counts or ratings); looking like a clone of any competitor; a quiz that rewards lucky guesses; losing a student's work on reload; blocking the student while files process; a leaked API key.

## 4. User journeys

1. **First session.** Landing, sign in (Google or email, or demo login), empty My subjects, "Add your first subject", name + exam date, drop files tagged material/past paper/syllabus, watch per-file progress, start on finished topics while others process.
2. **Tonight.** Open subject, read headline ("Start with what's most likely to come"), open the top High topic, read the 30-second notes, check slide sources, take Quiz me, hit a misconception, see the red callout, continue.
3. **Skip what I know.** Open a fresh topic, take the 4-question placement test, start at the right level.
4. **Fix weak spots.** Revise weak topics: targeted explanation, short re-quiz at the stuck level, topic leaves Needs work.
5. **Plan.** Enter hours available, get ordered steps (weak + high first), tick off, reorder; plan updates as results arrive.
6. **Add material later.** "Add files" on the subject page; topics keep identity and progress; "Ranking updated, refresh" notice.

## 5. Functional requirements by screen

**Landing (public).** Hero, 3-step how it works, Bloom staircase, comparison with "typical notes & PYQ sites" (no competitor named), any-course section, CTA, footer. No testimonials or user numbers. Indexable (server-rendered).

**Sign in.** Google or email/password through Supabase; demo login fallback so the site runs without external accounts. Protected routes redirect to `/login?next=<path>` and return after sign-in.

**My subjects.** Card per subject: name, exam countdown, counts (strong/weak/not tested), next action ("3 weak topics"). Sorted by nearest exam date. New subject button. Usage meter near limits.

**New subject / add files.** Name (required), exam date, exam type. One drop zone; per-file role tag. Client and server enforce type and size limits with a friendly message per file; other files still upload (HTTP 207 on partial rejection). Per-file stage and progress ("Reading diagrams 18 of 26"); failed file shows plain reason and retry; never fails the whole subject.

**Subject page.** Breadcrumb, exam countdown, topic count, file chips. Topics grouped High/Medium/Low (or by syllabus unit), each with title, Misconception badge, "In N files, asked in N past papers", 6-segment Bloom bar labelled "At Level, next Level" or "Not tested yet", action button. Missing syllabus topics listed as "No material found". Side column: Tonight's plan and Needs work. Processing and all-failed states, never a blank list.

**Topic page.** Priority, past-paper count, unit, file count. Tabs: Exam notes (bullets with source chips, definitions, "How it's usually asked"), Key definitions, Past-paper questions, Ask AURA (strict vs general, source label per answer, 50 per day). Right: slide viewer with caption, Your level card, Quiz me, Placement test (only until first quizzed).

**Quiz.** Focus mode. Bloom ladder, large question, options A-D, confidence 1-5; Check answer disabled until both chosen. Keyboard: A-D, 1-5, Enter. Feedback each question: correct option, own wrong option with confidence, explanation, source link. Misconception gets a distinct callout and next question stays at the same level. Resume after reload on the same unanswered question. Double submit records once. End summary: level reached, misconceptions, next step. Written question offered at level 5 or above, skippable.

**Revise, Plan, Settings.** As in journeys 4 and 5. Settings: theme, account, sign out, delete subject, delete account (removes all files and data).

## 6. Learning model

- **Six Bloom levels:** Remember, Understand, Apply, Analyze, Evaluate, Create. MCQs cover 1 to 4; written covers 5 and 6.
- **Up:** two consecutive answers correct *and* confidence >= 3. **Down:** two consecutive wrong at a level (never below 1).
- **Misconception:** wrong with confidence >= 4. Resolved by a later correct and confident answer on the topic.
- **Status:** not tested; weak (level <= 2 or unresolved misconception); in progress (level 3); strong (level >= 4, no misconception).
- **Placement:** four questions, one per level 1 to 4; pass = correct and confidence >= 3; start level = highest consecutive pass + 1 (max 5). A confident wrong answer still flags a misconception.
- **Written:** AI-marked against the student's material; score >= 70% passes (Evaluate to Create to complete); no confidence tap.
- **Quiz length:** 10 questions. A quiz also ends on reaching level 5.
- Rules are one tested module in the frontend and are ported exactly to the backend ([ADR 0008](../decisions/0008-six-bloom-levels-and-learning-rules.md)).

## 7. Limits

| Limit | Value |
|---|---|
| Subjects per student | 10 |
| Files per subject | 30 |
| Pages/slides per subject | 300 |
| File size | 50 MB |
| Ask AURA messages per day | 50 |
| Accepted types | pdf, ppt, pptx, doc, docx, txt, jpg, jpeg, png |

Hitting a limit shows a clear message, never a raw error. See [ADR 0010](../decisions/0010-usage-limits.md).

## 8. Success metrics

| Metric | Definition | Initial target |
|---|---|---|
| Activation | New users who upload at least one file and open a topic within the first session | 50% |
| Time to first topic | Upload start to first topic visible | under 5 minutes for a 30-page deck |
| Quiz completion | Started quizzes finished | 70% |
| Weak to strong conversions | Topics moving from weak to in-progress/strong per active subject | 2 or more per subject before exam |
| Retention to exam day | Users who return on 2 or more distinct days before the exam date | 40% |
| Misconception resolution | Flagged misconceptions resolved within 7 days | 60% |

Metrics need privacy-respecting analytics (optional, roadmap Later). Targets are starting hypotheses to revisit after real usage.

## 9. Competitive positioning

Typical notes and past-paper (PYQ) sites give generic, one-size notes and old questions. AURA works from the student's own material, ranks topics for *their* exam, tests understanding at six cognitive levels with confidence tracking, and says where they stand. Borrow the calm, generous feel; do not copy any competitor's mascot, wording or identity, and never name a competitor in product copy.

## 10. Risks

| Risk | Mitigation |
|---|---|
| AI-generated questions are wrong or ungrounded | Generate from the student's text with a source reference; show the source after every answer; heuristic fallback is extractive, so it stays grounded |
| OCR quality on handwriting | Show extraction detail; allow retry; roadmap OCR with vision models |
| Vision-model cost and latency | Per-file progress; diagrams stage skipped when no provider; ratelimit |
| Processing blocks requests at scale | Background worker pool; per-file stages; start on finished topics |
| Leaked key in git history | Revoke at NVIDIA; server-side config only ([security](../operations/security.md)) |
| Students gaming confidence | Advancing needs correct *and* confident; misconceptions are penalised |
| Privacy of student files | Per-user storage paths, owner-only reads, delete removes files |
| Topic list churn after adding files | Stable topic ids and progress; "Ranking updated" notice |
