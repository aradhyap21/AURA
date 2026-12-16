from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..deps import JsonBody, as_dict, current_user, get_db, get_provider, owned_topic, owned_written
from ..errors import invalid, not_found
from ..services.ai.base import AIProvider
from ..services.learning.written import start_written, submit_written, written_view

router = APIRouter()
MAX_WRITTEN_CHARS = 10_000


@router.post("/topics/{topic_id}/written", response_model=s.WrittenQuestion, status_code=201)
def start(topic_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db),
          provider: AIProvider = Depends(get_provider)):
    ws, item = start_written(db, user, owned_topic(db, user, topic_id), provider)
    return written_view(ws, item)


@router.get("/written/{written_id}", response_model=s.WrittenQuestion)
def get_written(written_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    ws = owned_written(db, user, written_id)
    item = db.get(m.WrittenBank, ws.bank_id)
    if item is None:
        raise not_found()
    return written_view(ws, item)


@router.post("/written/{written_id}/answer", response_model=s.WrittenResult)
def answer(written_id: str, body: JsonBody, user: m.User = Depends(current_user), db: Session = Depends(get_db),
                 provider: AIProvider = Depends(get_provider)):
    ws = owned_written(db, user, written_id)
    body = as_dict(body) or {}
    text = body.get("text") if isinstance(body.get("text"), str) else ""
    if len(text) > MAX_WRITTEN_CHARS:
        raise invalid(f"Keep your answer under {MAX_WRITTEN_CHARS:,} characters.")
    return submit_written(db, user, ws, db.get(m.Topic, ws.topic_id), text, provider)
