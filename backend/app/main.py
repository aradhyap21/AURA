"""App factory: `uvicorn backend.app.main:app` from the repository root."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import Settings, get_settings
from .db import create_all, make_engine, make_session_factory
from .errors import install_handlers
from .routers import files, me, subjects, topics
from .services.ai import get_provider
from .services.processing.pipeline import ProcessingManager
from .services.storage import Storage

log = logging.getLogger("aura")

# Routers added by later work (quiz, written, plan, ask, account deletion) are listed here when present.
ROUTERS = [me.router, subjects.router, files.router, topics.router]
try:  # B3 modules, optional until they exist
    from .routers import ask, plan, quiz, written  # type: ignore

    ROUTERS += [quiz.router, written.router, plan.router, ask.router]
except ImportError:
    pass


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    engine = make_engine(settings.database_url)
    sessions = make_session_factory(engine)
    storage = Storage(settings.storage_path)
    provider = get_provider(settings)
    manager = ProcessingManager(sessions, storage, lambda: provider, settings.workers)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        create_all(engine)
        n = manager.requeue_unfinished()
        if n:
            log.info("re-queued %d unfinished files", n)
        yield
        manager.shutdown()
        engine.dispose()

    app = FastAPI(title="AURA API", lifespan=lifespan)
    app.state.settings, app.state.engine, app.state.sessions = settings, engine, sessions
    app.state.storage, app.state.provider, app.state.manager = storage, provider, manager
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_credentials=False,
                       allow_methods=["*"], allow_headers=["*"], expose_headers=["X-Aura-Source"])
    install_handlers(app)

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    for r in ROUTERS:
        app.include_router(r, prefix="/api")
    return app


def __getattr__(name: str):  # lazy `app` so importing the module has no side effects (uvicorn backend.app.main:app)
    if name == "app":
        app = create_app()
        globals()["app"] = app
        return app
    raise AttributeError(name)
