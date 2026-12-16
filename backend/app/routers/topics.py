from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..auth import authenticate, verify_image_token
from ..config import Settings
from ..deps import current_user, get_db, get_settings, get_storage, get_or_create_user, owned_source, owned_subject, owned_topic
from ..errors import not_found
from ..services.storage import Storage
from ..views import source_view, topic_detail, topics_response

router = APIRouter()
MEDIA = {".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}


@router.get("/subjects/{subject_id}/topics", response_model=s.TopicsResponse)
def list_topics(subject_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    return topics_response(owned_subject(db, user, subject_id))


@router.get("/topics/{topic_id}", response_model=s.TopicDetail)
def get_topic(topic_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    return topic_detail(owned_topic(db, user, topic_id))


@router.get("/sources/{source_id}", response_model=s.Source)
def get_source(source_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db),
               settings: Settings = Depends(get_settings), storage: Storage = Depends(get_storage)):
    return source_view(owned_source(db, user, source_id), settings, storage)


@router.get("/sources/{source_id}/image")
def get_source_image(source_id: str, request: Request, t: str | None = None, db: Session = Depends(get_db),
                     settings: Settings = Depends(get_settings), storage: Storage = Depends(get_storage)):
    """Bearer (owner) or a valid signed `t` token, because <img> cannot send headers."""
    if t and verify_image_token(settings, source_id, t):
        src = db.get(m.Source, source_id)
        if src is None:
            raise not_found()
    else:
        user = get_or_create_user(db, authenticate(request.headers.get("authorization"), settings), settings)
        src = owned_source(db, user, source_id)
    path = storage.resolve_image(src.image_path)
    if path is None:
        raise not_found()
    return FileResponse(path, media_type=MEDIA.get(path.suffix.lower(), "application/octet-stream"),
                        headers={"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"})
