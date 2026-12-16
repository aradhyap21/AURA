# Data model

SQLAlchemy 2.0 models in `backend/app/models.py`. Ids are string UUIDs (`uuid4().hex`) unless noted. All timestamps are UTC. Every user-owned row is reachable from `users.id`; deleting a user cascades to everything.

```mermaid
erDiagram
  users ||--o{ subjects : owns
  subjects ||--o{ files : has
  subjects ||--o{ units : has
  subjects ||--o{ topics : has
  units ||--o{ topics : groups
  files ||--o{ sources : yields
  topics ||--o{ note_points : has
  topics ||--o{ definitions : has
  topics ||--o{ past_paper_questions : has
  topics ||--o{ question_bank : has
  topics ||--o{ written_bank : has
  topics ||--|| topic_progress : tracks
  topics ||--o{ quiz_sessions : has
  quiz_sessions ||--o{ quiz_answers : has
  topics ||--o{ written_sessions : has
  subjects ||--o{ plans : has
  plans ||--o{ plan_steps : has
  users ||--o{ ask_usage : has
```

## Tables

| Table | Key fields | Notes |
|---|---|---|
| `users` | `id` (auth subject), `email?`, `name?`, `created_at` | Created on first authenticated request |
| `subjects` | `id`, `user_id`, `name`, `exam_date?`, `exam_type?`, `ranking_version`, `created_at` | Max 10 per user. `Subject.counts/files/nextAction` are derived on read |
| `files` | `id`, `subject_id`, `name`, `size_bytes`, `role` (material, past_paper, syllabus), `kind` (pdf, pptx, docx, txt, image), `pages`, `stage`, `progress_done?`, `progress_total?`, `detail`, `error?`, `storage_path`, `created_at` | Stage: queued, extracting, ocr, diagrams, done, failed. Max 30 per subject, 300 pages total |
| `units` | `id`, `subject_id`, `name`, `order` | From syllabus lines "Unit N" / "Module N" |
| `topics` | `id`, `subject_id`, `unit_id?`, `title`, `norm_title`, `priority` (high/medium/low), `file_count`, `past_paper_count`, `base_score`, `archived`, `created_at` | `norm_title` used to match across rebuilds so ids persist. Archived when all sources vanish |
| `missing_syllabus_topics` | `id`, `subject_id`, `unit_id`, `title` | Syllabus lines with no matching topic |
| `sources` | `id`, `file_id`, `topic_id?`, `locator` (e.g. "s14", "p3"), `label` (e.g. "L3 · s14"), `image_path?`, `caption?` | `Source.imageUrl` = `/api/sources/{id}/image` |
| `note_points` | `id`, `topic_id`, `order`, `html` (b/i only), `source_id?` | |
| `definitions` | `id`, `topic_id`, `term`, `text`, `source_id?` | |
| `past_paper_questions` | `id`, `topic_id`, `paper`, `year?`, `text`, `marks?` | Split from past-paper files by numbering regex |
| `question_bank` | `id`, `topic_id`, `level` (1 to 4), `text`, `options` (JSON, 4), `correct_index`, `explanation`, `source_id?`, `used_count` | Pool per topic and level, topped up on demand |
| `written_bank` | `id`, `topic_id`, `level` (5, 6), `prompt`, `hint`, `reference`, `keywords` (JSON) | |
| `topic_progress` | `topic_id` (PK), `user_id`, `level`, `streak_correct`, `streak_wrong`, `unresolved_misconception`, `answered`, `complete` | Mirrors `TopicProgress` |
| `quiz_sessions` | `id`, `topic_id`, `user_id`, `mode` (quiz/placement), `total`, `idx`, `current_question_id?`, `finished`, `start_level`, `end_level?`, `misconceptions`, `written_available`, `created_at` | One unfinished session per topic |
| `quiz_answers` | `id`, `session_id`, `question_id`, `option_index`, `confidence`, `correct`, `misconception`, `result_json`, `created_at` | Unique (`session_id`, `question_id`) gives idempotency; `result_json` stores the original `AnswerResult` to replay |
| `written_sessions` | `id`, `topic_id`, `user_id`, `bank_id`, `level`, `text?`, `score?`, `passed?`, `feedback?`, `created_at` | |
| `plans` | `id`, `subject_id`, `minutes`, `created_at` | One per subject (new replaces old) |
| `plan_steps` | `id`, `plan_id`, `topic_id`, `title`, `minutes`, `label`, `done`, `order` | |
| `ask_usage` | `user_id`, `day` (date), `count` | PK (`user_id`, `day`); resets by date |

## Derived values

- `topics[].status` = `topic_status(progress)`.
- `subjects.counts` from topic statuses; `subjects.files` from file stages; `nextAction` = "N weak topics", else "N topics not tested", else null.
- `TopicSummary.progress` returns defaults (`initial_progress`) if no `topic_progress` row exists.
