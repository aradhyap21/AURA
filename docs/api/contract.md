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
| 429 | `limit_reached` | Subject, file, page or Ask limit (the `detail` says which: `too_many_subjects`, `too_many_files`, `too_many_pages`, `ask_limit`) |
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
| `POST /subjects/{id}/files` | multipart: repeated `file` and `role` parts (`material`, `past_paper`, `syllabus`), in matching order | 201 or **207** `{accepted: SubjectFile[], rejected: {name, reason}[]}`. 207 when at least one file is rejected (type, size > 50 MB, > 30 files, > 300 pages); other files still upload. `reason` is the friendly message |
| `POST /files/{id}/retry` | none | 200 `SubjectFile` (re-queued) |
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
| `POST /topics/{id}/quizzes` | `{mode: "quiz"|"placement"}` | 200/201 `QuizSession`. Returns the existing unfinished session if one exists |
| `GET /topics/{id}/quizzes/active` | none | 200 `QuizSession` or **204** |
| `GET /quizzes/{id}` | none | 200 `QuizSession` (resume after reload) |
| `POST /quizzes/{id}/answers` | `{questionId, optionIndex: 0..3, confidence: 1..5}` | 200 `AnswerResult`. Repeating a `questionId` returns the same result with no state change. 400 if not the current question |

### Written

| Method and path | Request | Response |
|---|---|---|
| `POST /topics/{id}/written` | none | 200 `WrittenQuestion`. 409 `invalid` if topic level < 5 |
| `POST /written/{id}/answer` | `{text}` | 200 `WrittenResult` `{score, passed, feedback, progress}` |

### Remediation and plan

| Method and path | Request | Response |
|---|---|---|
| `GET /topics/{id}/remediation` | none | 200 `Remediation` |
| `GET /subjects/{id}/plan` | none | 200 `Plan` or **204** |
| `POST /subjects/{id}/plan` | `{minutes}` (clamped to 15..480) | 200/201 `Plan`; replaces any earlier plan |
| `PATCH /plans/{id}` | `{steps: [{id, done}], order: string[]}` | 200 `Plan`. 400 if ids do not match the plan's steps exactly |

### Ask AURA (streaming)

`POST /topics/{id}/ask` with `{question, strict}`.

- 200 with `Content-Type: text/plain; charset=utf-8`, chunked transfer; the body is the answer text streamed in chunks.
- Response header `X-Aura-Source: document | general` (expose it to browsers via CORS `Access-Control-Expose-Headers`).
- 429 `limit_reached` with `detail: "ask_limit"` after 50 messages per user per day.
- `strict: true` always answers from the topic's material and reports `document`.

## Notes

- `QuizSession.current` is `null` once `finished`. `AnswerResult.session` is the updated session so the client needs no extra GET.
- `Subject.nextAction` is derived: "N weak topics", else "N topics not tested", else `null`.
- `Source.imageUrl` is `/api/sources/{id}/image?t=<signed token>`, valid for one hour, so it can be used directly in an `<img>` tag.
