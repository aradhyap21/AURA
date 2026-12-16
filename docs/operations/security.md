# Security

## Secrets policy

- No API keys in client code, the repository or build output. The NVIDIA NIM key lives only in server environment variables (`NVIDIA_API_KEY`); `.env` is git-ignored and `.env.example` documents the names.
- Only public values may use the `NEXT_PUBLIC_` prefix (Supabase URL and anon key).
- Python code reads the key with `os.environ["NVIDIA_API_KEY"]` and raises a clear error when it is missing.

## Leaked key: action required

A NVIDIA NIM key (`nvapi-...`) was hard-coded in `gemini_enhancer.py`, `question_service.py`, `notes_service.py` and `topic_enhancer.py`. The literals are now removed from the code, **but they remain in git history**, and history is not rewritten here (other clones and forks would still hold it). Therefore:

1. **Revoke the key** at NVIDIA (build.nvidia.com, account, API keys) and create a new one. Anyone with repository access, or any past clone, can use the old key at the owner's expense and quota.
2. Put the new key only in the server environment.
3. Optionally scan for other leaks (`git log -p | grep nvapi`, or a tool such as gitleaks).

## Authentication and authorisation

- Bearer tokens on every API call. Production: Supabase JWT, HS256, `aud=authenticated`, `exp` enforced, `sub` = user id. Development: `demo.<id>` tokens, only when `ALLOW_DEMO_AUTH=true`. The default is **false** (fails closed); `make dev`, `scripts/dev.sh` and the tests turn it on. Anyone can mint a demo token, so the app refuses to start when `ALLOW_DEMO_AUTH=true` and `SUPABASE_JWT_SECRET` are both set, unless `ALLOW_DEMO_AUTH_IN_PROD=true` is set deliberately.
- Every query is scoped by the authenticated user id. Another user's resource returns 404, never 403, so ids cannot be probed.
- Source images use short-lived signed URLs (1 hour) bound to the source id.
- If Supabase Postgres is used, enable row-level security on every table as a second line of defence.

## Data privacy and deletion

- A student's files, notes and progress are visible only to them. Files are stored under `/{user}/{subject}/`; with Supabase Storage use private buckets.
- Deleting a file, subject or account removes rows and files from storage (`DELETE /api/files/{id}`, `/subjects/{id}`, `/me`).
- Student material is sent to NVIDIA NIM only when the NIM provider is active. The heuristic provider is fully offline. Say so in the privacy policy before launch.
- Uploads are limited by type and size (50 MB), stored under sanitised names, and parsed in-process; run the backend as an unprivileged user and consider a sandbox for parsers in production.
- Logs must not contain file contents or tokens.

## Hardening checklist before launch

- [ ] Old NVIDIA key revoked
- [ ] `ALLOW_DEMO_AUTH=false`, `SEED_DEMO_SUBJECT=false`
- [ ] `SUPABASE_JWT_SECRET` and `IMAGE_SIGNING_SECRET` set
- [ ] `CORS_ORIGINS` limited to the real web origin
- [ ] HTTPS only; rate limiting at the proxy
- [ ] Postgres backups; storage volume backups
