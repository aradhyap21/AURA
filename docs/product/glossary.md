# Glossary

| Term | Meaning |
|---|---|
| **Subject** | A student's course or exam (for example "Operating Systems"). Owns files, topics, plans. Max 10 per student |
| **File** | An uploaded document in a subject, with a **role** (material, past paper, syllabus) and a processing **stage** |
| **Role** | `material` (study material, default), `past_paper` (old exam questions), `syllabus` (unit list) |
| **Stage** | Processing state of a file: `queued`, `extracting`, `ocr`, `diagrams`, `done`, `failed` |
| **Topic** | A unit of study extracted from the combined material of a subject, ranked by priority. Has notes, definitions, sources, quiz pools |
| **Priority** | High / Medium / Low exam likelihood. Derived from how much material covers a topic, and boosted by past-paper appearances |
| **Unit** | A syllabus grouping ("Unit 2: Scheduling"). Topics are assigned to units by keyword overlap |
| **Missing syllabus topic** | A syllabus line with no matching topic: the student has no material for it |
| **Source / source ref** | A slide or page a note, definition or answer came from. Shown as a chip like `L3 · s14` that opens the original image with a caption |
| **Past-paper question** | A question parsed from an uploaded past paper and mapped to a topic |
| **How it's asked** | A callout summarising how past papers phrase questions on a topic (only shown when past papers exist) |
| **Bloom level** | One of six cognitive levels: 1 Remember, 2 Understand, 3 Apply, 4 Analyze, 5 Evaluate, 6 Create. Each topic has a current level per student |
| **Confidence** | The student's self-rating on each MCQ, 1 Guessing to 5 Certain. Confident means 3 or more |
| **Misconception** | A wrong answer given with confidence 4 or 5. Flagged red, listed in Needs work, and stays unresolved until a later confident correct answer |
| **Streak** | Consecutive correct-and-confident (or wrong) answers at the current level. Two correct and confident move up, two wrong move down |
| **Topic status** | `not_tested`, `weak` (level 1 to 2 or unresolved misconception), `in_progress` (level 3), `strong` (level 4 or above with no misconception) |
| **Placement test** | Four questions (levels 1 to 4) a student can take on a fresh topic to start at the highest level passed without a gap |
| **Written question** | Optional free-text question at levels 5 and 6, AI-marked. 70% or more passes the level |
| **Question pool / bank** | Pre-generated MCQs per topic and level, topped up on demand, so quizzes start instantly |
| **Remediation** | A targeted explanation of a specific misconception or gap, followed by a short re-quiz |
| **Tonight's plan** | An ordered, time-boxed list of steps built from available minutes: weak + high first, then not-tested high, then the rest |
| **Ask AURA** | Topic-scoped chat. `strict` limits answers to the student's notes; otherwise general knowledge is allowed and labelled |
| **Ranking version** | An integer on a subject's topic list that bumps when new material changes the ranking, so the UI can show "Ranking updated" instead of reordering under the cursor |
| **Provider** | The AI backend behind generation and marking: NVIDIA NIM or the offline heuristic provider |
| **Demo token** | `demo.<id>` bearer token accepted in development, so the app runs without any external accounts |
