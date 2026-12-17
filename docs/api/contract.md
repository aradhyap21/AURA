# API contract

Source of truth for shapes: `web/src/lib/api/types.ts`; for endpoints: `web/src/lib/api/client.ts`. The real backend and the MSW mock implement exactly this. JSON uses camelCase. All paths are under `/api`.

## Conventions

- **Auth:** `Authorization: Bearer <token>`. Demo token `demo.<id>` (dev) or a Supabase JWT.
- **Content type:** `application/json`, except upload (`multipart/form-data`) and Ask (streamed `text/plain`).
- **Success codes:** 200 OK, 201 Created, 204 No Content, 207 Multi-Status (partial upload).
- **Error body:** `{ "code": ApiErrorCode, "message": string, "detail"?: string }`, `ApiErrorCode = unauthorized | not_found | limit_reached | invalid | server`.

| Status | Code | When |
|---|---|---|
| 400 | `invalid` | Bad input, answering a question that is not current, plan ids mismatch |
| 401 | `unauthorized` | Missing or invalid token |
| 404 | `not_found` | Unknown id, or belongs to another user |
| 409 | `invalid` | State conflict, for example written question below level 5 |
| 429 | `limit_reached` | Subject or Ask limit (the `detail` says which: `too_many_subjects`, `ask_limit`). File and page limits on upload are **not** 429: they are per-file rejections in a 207 response |
| 500 | `server` | Unexpected failure (generic message) |

Types named below (`Subject`, `TopicsResponse`, ...) are defined in `types.ts`.

## Endpoints

### Account

| Method and path | Request | Response |
|---|---|---|
| `GET /me/usage` | none | 200 `Usage` `{subjects, askToday, limits}` |
| `DELETE /me` | none | 204. Deletes all rows and files of the user |
| `GET /health` | none (no auth) | 200 `{status:"ok"}` |

### Subjects

| Method and path | Request | Response |
|---|---|---|
| `GET /subjects` | none | 200 `Subject[]`, sorted by `examDate` ascending, nulls last |
| `POST /subjects` | `{name, examDate: string|null, examType: string|null}` | 201 `Subject`. 400 if name empty ("Give your subject a name."). 429 at 10 subjects |
| `GET /subjects/{id}` | none | 200 `Subject`; 404 |
| `PATCH /subjects/{id}` | partial `{name, examDate, examType}` | 200 `Subject` |
| `DELETE /subjects/{id}` | none | 204. Cascades to files, topics, quizzes, plans |

### Files

| Method and path | Request | Response |
|---|---|---|
| `GET /subjects/{id}/files` | none | 200 `SubjectFile[]` with current `stage`, `progress`, `detail`, `error` |
| `POST /subjects/{id}/files` | multipart: repeated `file` and `role` parts (`material`, `past_paper`, `syllabus`), in matching order | 201 or **207** `{accepted: SubjectFile[], rejected: {name, reason}[]}`. 207 when at least one file is rejected (type, size > 50 MB, > 30 files, > 300 pages); other files still upload. `reason` is the friendly message. The web client sends **one file per request** (at most 2 in flight) because one request is capped at 200 MB. Page cap: the real page count of a PDF or the slide count of a PPTX is read at upload and used for the cap; the size estimate (R7) is only the fallback when counting fails. A file that would push the subject over 300 is rejected with "This file has {n} pages/slides, but this subject only has room for {left} more (limit 300)."; "This subject has reached 300 pages/slides." only when the subject is already full. Old `.ppt`/`.doc` files are accepted; the backend converts them with LibreOffice (`soffice`) when it is installed, otherwise the file fails with "This is an older .ppt/.doc file. Save it as .pptx/.docx and upload it again." |
| `POST /files/{id}/retry` | none | 200 `SubjectFile` (re-queued). **409** `invalid` "Only failed files can be retried." for any other stage |
| `DELETE /files/{id}` | none | 204 |

### Topics and sources

| Method and path | Request | Response |
|---|---|---|
| `GET /subjects/{id}/topics` | none | 200 `TopicsResponse` `{topics, units, missingSyllabusTopics, rankingVersion}`, sorted high, medium, low (stable within a priority). Empty while no material file is done |
| `GET /topics/{id}` | none | 200 `TopicDetail` |
| `GET /sources/{id}` | none | 200 `Source` `{id, fileName, locator, imageUrl, caption}` |
| `GET /sources/{id}/image` | Bearer, or `?t=` signed token from `Source.imageUrl` | 200 image bytes (PNG/JPEG) or 404 |

### Quiz and placement

| Method and path | Request | Response |
|---|---|---|
| `POST /topics/{id}/quizzes` | `{mode: "quiz"|"placement"}` | **201** new `QuizSession`; **200** the existing unfinished session of the same mode; **409** `invalid` "You have a quiz in progress for this topic. Resume it first." when the unfinished session is in the other mode (R9) |
| `GET /topics/{id}/quizzes/active` | none | 200 `QuizSession` or **204** |
| `GET /quizzes/{id}` | none | 200 `QuizSession` (resume after reload) |
| `POST /quizzes/{id}/answers` | `{questionId, optionIndex: 0..3, confidence: 1..5}` | 200 `AnswerResult`. A replay (R6: the `questionId` was answered earlier and is not the current question) returns the stored result with no state change; the current question is always a new answer. 400 `invalid` if neither current nor answered earlier, or if `optionIndex`/`confidence` are out of range. `correctIndex` is only ever sent in the result |

### Written

| Method and path | Request | Response |
|---|---|---|
| `POST /topics/{id}/written` | none | **201** `WrittenQuestion`. 409 `invalid` if topic level < 5 |
| `GET /written/{id}` | none | 200 `WrittenQuestion` (resume after reload). `result` is `null` until marked, then the stored `WrittenResult` |
| `POST /written/{id}/answer` | `{text}` | 200 `WrittenResult` `{score, passed, feedback, progress}`. `passed = score >= PASS_MARK (0.7)` (R8). Idempotent: a repeat submit returns the stored result |

### Remediation and plan

| Method and path | Request | Response |
|---|---|---|
| `GET /topics/{id}/remediation` | none | 200 `Remediation` |
| `GET /subjects/{id}/plan` | none | 200 `Plan` or **204** |
| `POST /subjects/{id}/plan` | `{minutes}` (rounded to a whole number, then clamped to 15..480) | **201** `Plan`; replaces any earlier plan. 400 if `minutes` is not a number |
| `PATCH /plans/{id}` | `{steps: [{id, done}], order: string[]}` | 200 `Plan`. 400 if `order` is not an exact permutation of the step ids, a step id is unknown or duplicated, or `done` is not a boolean |

### Ask AURA (streaming)

`POST /topics/{id}/ask` with `{question, strict}`.

- 200 with `Content-Type: text/plain; charset=utf-8`, chunked transfer; the body is the answer text streamed in chunks.
- Response header `X-Aura-Source: document | general` (expose it to browsers via CORS `Access-Control-Expose-Headers`).
- 429 `limit_reached` with `detail: "ask_limit"` after 50 messages per user per day.
- `strict: true` always answers from the topic's material and reports `document`. With `strict: false` the header is `general` when no sentence of the material shares a content word with the question and the question does not use a title word.
- The ask is counted before streaming. The day is the UTC date. An empty question is 400 `invalid` "Type a question first.".

## Rulings now decided

- **R6** A submit is a replay only when its `questionId` was answered earlier and is not the current question. Results are stored per answer. Unseen questions at a level are preferred before cycling; the pool is topped up from the AI provider when fewer than 3 unseen questions remain.
- **R7** Pages count toward the 300-page cap unless the file failed. A file's pages are its real page or slide count where it can be read at upload (PDF, PPTX), else the size estimate: pdf ceil(KB/100), pptx ceil(KB/200), docx/txt ceil(KB/50), image 1.
- **R8** `PASS_MARK = 0.7` is the one pass threshold for written answers.
- **R9** One active quiz per topic: same mode resumes (200), another mode is 409 "You have a quiz in progress for this topic. Resume it first."
- **R10** A written answer changes progress only if the topic is still at the level the question was asked at; otherwise the result is returned (`passed` computed) and progress is untouched.
- **R11** The plan updates as quiz results come in: when a quiz (or written answer) leaves a topic neither weak nor not tested, that topic's plan steps become `done`.

## Notes

- `QuizSession.current` is `null` once `finished`. `AnswerResult.session` is the updated session so the client needs no extra GET.
- `Subject.nextAction` is derived: "N weak topics", else "N topics not tested", else `null`.
- `Source.imageUrl` is `/api/sources/{id}/image?t=<signed token>`, valid for one hour, so it can be used directly in an `<img>` tag.
