.PHONY: dev backend web test

# Dev-only defaults: demo tokens on, fixed image-signing secret so image URLs survive --reload restarts.
DEV_ENV = ALLOW_DEMO_AUTH=true SEED_DEMO_SUBJECT=true IMAGE_SIGNING_SECRET=$${IMAGE_SIGNING_SECRET:-dev-insecure-signing-secret}

dev:
	./scripts/dev.sh

backend:
	$(DEV_ENV) python -m uvicorn backend.app.main:app --reload --port 8000

web:
	cd web && NEXT_PUBLIC_API_MODE=http NEXT_PUBLIC_DEMO_LOGIN=true NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api npm run dev

test:
	ALLOW_DEMO_AUTH=true python -m pytest backend/tests -q
