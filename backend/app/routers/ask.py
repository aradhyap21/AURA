"""Ask AURA: a streamed plain-text answer grounded in the topic's material. 50 asks per user per UTC day."""
from __future__ import annotations

import re

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import clock
from .. import models as m
from ..deps import JsonBody, as_dict, current_user, get_db, get_provider, owned_topic
from ..errors import ApiError, invalid
from ..services.ai.base import AIProvider
from ..services.ai.heuristic import HeuristicProvider
from ..services.learning.limits import LIMITS, rejection_message
from ..services.text import content_tokens, stem

router = APIRouter()
MAX_QUESTION_CHARS = 2000


def count_ask(db: Session, user_id: str) -> None:
    """Counts one ask for today (UTC) or raises the 429. The limit check and the increment are one UPDATE."""
    day, cap = clock.today(), LIMITS["askPerDay"]
    if db.get(m.AskUsage, (user_id, day)) is None:
        try:
            db.add(m.AskUsage(user_id=user_id, day=day, count=0))
            db.commit()
        except IntegrityError:
            db.rollback()
    res = db.execute(update(m.AskUsage).where(m.AskUsage.user_id == user_id, m.AskUsage.day == day, m.AskUsage.count < cap)
                     .values(count=m.AskUsage.count + 1))
    db.commit()
    if res.rowcount == 0:
        raise ApiError(429, "limit_reached", rejection_message("ask_limit"), "ask_limit")


def topic_context(t: m.Topic) -> str:
    plain = lambda h: re.sub(r"<[^>]+>", "", h)  # noqa: E731
    parts = [plain(n.html) for n in t.notes] + [f"{d.term}: {d.text}" for d in t.definitions]
    return " ".join(parts + [t.source_text or ""])


def is_general(t: m.Topic, question: str, context: str) -> bool:
    """Low retrieval score: no sentence of the material shares a content word with the question, and no title word is used."""
    if HeuristicProvider.retrieve(question, context, 1):
        return False
    title = {stem(w) for w in content_tokens(t.title)}
    return not (title & {stem(w) for w in content_tokens(question)})


@router.post("/topics/{topic_id}/ask")
def ask(topic_id: str, body: JsonBody, user: m.User = Depends(current_user), db: Session = Depends(get_db),
              provider: AIProvider = Depends(get_provider)):
    topic = owned_topic(db, user, topic_id)
    body = as_dict(body) or {}
    question = body.get("question").strip() if isinstance(body.get("question"), str) else ""
    if not question:
        raise invalid("Type a question first.")
    if len(question) > MAX_QUESTION_CHARS:
        raise invalid(f"Keep your question under {MAX_QUESTION_CHARS:,} characters.")
    strict = body.get("strict") is True
    count_ask(db, user.id)  # counted before streaming
    context = topic_context(topic)
    source = "document" if strict or not is_general(topic, question, context) else "general"

    def stream():
        got = False
        for piece in provider.answer(question, context, strict):
            got = True
            yield piece
        if not got:
            yield "I could not put an answer together. Try rephrasing your question."

    return StreamingResponse(stream(), media_type="text/plain; charset=utf-8", headers={"x-aura-source": source})
