#!/usr/bin/env bash
# Starts the backend (uvicorn, port 8000) and the web app (http mode, port 3000). Ctrl-C stops both.
set -euo pipefail
cd "$(dirname "$0")/.."

PY="${PYTHON:-python}"
# Dev-only: demo tokens on (the app fails closed otherwise) and a fixed image-signing secret so URLs survive reloads.
export ALLOW_DEMO_AUTH="${ALLOW_DEMO_AUTH:-true}"
export IMAGE_SIGNING_SECRET="${IMAGE_SIGNING_SECRET:-dev-insecure-signing-secret}"
$PY -m uvicorn backend.app.main:app --reload --port 8000 &
API=$!
trap 'kill $API 2>/dev/null || true' EXIT INT TERM

cd web
NEXT_PUBLIC_API_MODE=http NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api npm run dev
