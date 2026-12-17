#!/usr/bin/env bash
# Starts the backend (uvicorn, port 8000) and the web app in http mode (port 3000). Ctrl-C stops both.
set -uo pipefail
cd "$(dirname "$0")/.."

PY="${PYTHON:-python}"
# Dev-only: demo tokens on (the app fails closed otherwise), the demo subject seeded, and a fixed
# image-signing secret so image URLs survive --reload restarts.
export ALLOW_DEMO_AUTH="${ALLOW_DEMO_AUTH:-true}"
export SEED_DEMO_SUBJECT="${SEED_DEMO_SUBJECT:-true}"
export IMAGE_SIGNING_SECRET="${IMAGE_SIGNING_SECRET:-dev-insecure-signing-secret}"
export CORS_ORIGINS="${CORS_ORIGINS:-http://localhost:3000}"

kill_tree() { # kill a process and all its descendants
  local pid=$1 child
  for child in $(pgrep -P "$pid" 2>/dev/null); do kill_tree "$child"; done
  kill "$pid" 2>/dev/null || true
}
PIDS=()
cleanup() {
  trap - EXIT INT TERM
  for p in "${PIDS[@]}"; do kill_tree "$p"; done
  wait 2>/dev/null
}
trap cleanup EXIT
trap 'exit 130' INT TERM

$PY -m uvicorn backend.app.main:app --reload --port 8000 &
PIDS+=($!)

(cd web && NEXT_PUBLIC_API_MODE=http NEXT_PUBLIC_DEMO_LOGIN=true NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api exec npm run dev) &
PIDS+=($!)

echo "AURA dev: API http://localhost:8000/api  web http://localhost:3000  (Ctrl-C stops both)"
wait -n # if either server exits, shut the other one down too
