from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..deps import current_user, get_db, get_provider, json_body, owned_quiz, owned_topic
from ..errors import invalid
from ..services.ai.base import AIProvider
from ..services.learning import quiz as q
from ..services.learning.remediation import build_remediation

router = APIRouter()


def _out(model: s.Camel, status: int = 200) -> JSONResponse:
    return JSONResponse(model.model_dump(by_alias=True, mode="json"), status_code=status)


@router.post("/topics/{topic_id}/quizzes", response_model=s.QuizSession)
async def start_quiz(topic_id: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db),
                     provider: AIProvider = Depends(get_provider)):
    topic = owned_topic(db, user, topic_id)
    body = await json_body(request) or {}
    mode = body.get("mode")
    if mode not in ("quiz", "placement"):
        raise invalid("Choose a quiz or a placement test.")
    qs, created = q.start_session(db, user, topic, mode, provider)
    db.commit()
    return _out(q.session_view(db, qs, topic), 201 if created else 200)


@router.get("/topics/{topic_id}/quizzes/active")
def active_quiz(topic_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    topic = owned_topic(db, user, topic_id)
    qs = q.active_session(db, user.id, topic.id)
    return _out(q.session_view(db, qs, topic)) if qs else Response(status_code=204)


@router.get("/quizzes/{quiz_id}", response_model=s.QuizSession)
def get_quiz(quiz_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    qs = owned_quiz(db, user, quiz_id)
    return q.session_view(db, qs, db.get(m.Topic, qs.topic_id))


@router.post("/quizzes/{quiz_id}/answers", response_model=s.AnswerResult)
async def answer(quiz_id: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db),
                 provider: AIProvider = Depends(get_provider)):
    qs = owned_quiz(db, user, quiz_id, "We could not find that quiz.")
    body = await json_body(request)
    if not body or not isinstance(body.get("questionId"), str):
        raise invalid("Choose an answer and how sure you are.")
    return q.submit_answer(db, user, qs, db.get(m.Topic, qs.topic_id), body, provider)


@router.get("/topics/{topic_id}/remediation", response_model=s.Remediation)
def remediation(topic_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    return build_remediation(db, user, owned_topic(db, user, topic_id))
