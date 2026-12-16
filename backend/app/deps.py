"""FastAPI dependencies and ownership helpers. Another user's id is always 404, never 403."""
from __future__ import annotations

from typing import Iterator

from fastapi import Depends, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models as m
from .auth import AuthUser, authenticate
from .config import Settings
from .errors import not_found
from .services.ai.base import AIProvider
from .services.processing.pipeline import ProcessingManager
from .services.storage import Storage


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_db(request: Request) -> Iterator[Session]:
    with request.app.state.sessions() as db:
        yield db


def get_storage(request: Request) -> Storage:
    return request.app.state.storage


def get_provider(request: Request) -> AIProvider:
    return request.app.state.provider


def get_manager(request: Request) -> ProcessingManager:
    return request.app.state.manager


def current_user(request: Request, db: Session = Depends(get_db), settings: Settings = Depends(get_settings)) -> m.User:
    au: AuthUser = authenticate(request.headers.get("authorization"), settings)
    return get_or_create_user(db, au, settings)


def get_or_create_user(db: Session, au: AuthUser, settings: Settings) -> m.User:
    user = db.get(m.User, au.id)
    if user:
        return user
    from .seed import seed_demo_subject

    user = m.User(id=au.id, email=au.email, name=au.name)
    db.add(user)
    try:
        db.flush()
        if settings.seed_demo_subject:
            seed_demo_subject(db, user.id)
        db.commit()
    except IntegrityError:  # lost a race with a parallel first request
        db.rollback()
        user = db.get(m.User, au.id)
        assert user is not None
    return user


# ---- ownership --------------------------------------------------------------------------------

def owned_subject(db: Session, user: m.User, subject_id: str) -> m.Subject:
    s = db.get(m.Subject, subject_id)
    if s is None or s.user_id != user.id:
        raise not_found()
    return s


def owned_file(db: Session, user: m.User, file_id: str) -> m.SubjectFile:
    f = db.get(m.SubjectFile, file_id)
    if f is None:
        raise not_found()
    owned_subject(db, user, f.subject_id)
    return f


def owned_topic(db: Session, user: m.User, topic_id: str) -> m.Topic:
    t = db.get(m.Topic, topic_id)
    if t is None:
        raise not_found()
    owned_subject(db, user, t.subject_id)
    return t


def owned_source(db: Session, user: m.User, source_id: str) -> m.Source:
    src = db.get(m.Source, source_id)
    if src is None:
        raise not_found()
    owned_file(db, user, src.file_id)
    return src
