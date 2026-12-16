.PHONY: dev backend web test

dev:
	./scripts/dev.sh

backend:
	python -m uvicorn backend.app.main:app --reload --port 8000

web:
	cd web && NEXT_PUBLIC_API_MODE=http NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api npm run dev

test:
	python -m pytest backend/tests -q
