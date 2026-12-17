"""Written (Evaluate/Create) questions: choose or generate a prompt, mark through the provider, apply the score."""
from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ... import models as m
from ... import schemas as s
from ...errors import ApiError, not_found
from ...views import progress_of, progress_view
from ..ai.base import AIProvider
from ..processing.generation import top_up_written
from .quiz import store_progress, sync_plan_steps
from .rules import PASS_MARK, apply_written_score


def written_view(ws: m.WrittenSession, bank: m.WrittenBank) -> s.WrittenQuestion:
    result = None
    if ws.score is not None and ws.progress_json:  # marked: a reload shows the stored result
        result = s.WrittenResult(score=ws.score, passed=bool(ws.passed), feedback=ws.feedback or "",
                                 progress=s.TopicProgress.model_validate(ws.progress_json))
    return s.WrittenQuestion(id=ws.id, topic_id=ws.topic_id, level=bank.level, prompt=bank.prompt, hint=bank.hint, result=result)


def start_written(db: Session, user: m.User, topic: m.Topic, provider: AIProvider) -> tuple[m.WrittenSession, m.WrittenBank]:
    progress = progress_of(topic)
    if progress.level < 5:
        raise ApiError(409, "invalid", "Reach the Evaluate level first. Written questions unlock there.")
    level = min(progress.level, 6)

    def items(lv: int) -> list[m.WrittenBank]:
        return list(db.scalars(select(m.WrittenBank).where(m.WrittenBank.topic_id == topic.id, m.WrittenBank.level == lv)
                               .order_by(m.WrittenBank.id)))

    bank = items(level)
    if not bank:
        top_up_written(db, topic, level, provider)
        bank = items(level)
    if not bank:
        bank = list(db.scalars(select(m.WrittenBank).where(m.WrittenBank.topic_id == topic.id).order_by(m.WrittenBank.id)))
    if not bank:
        raise not_found()
    # Prefer a prompt this user has not been given yet, then cycle.
    used = {r[0]: r[1] for r in db.execute(select(m.WrittenSession.bank_id, func.count()).where(
        m.WrittenSession.topic_id == topic.id, m.WrittenSession.user_id == user.id).group_by(m.WrittenSession.bank_id))}
    item = min(bank, key=lambda b: used.get(b.id, 0))
    ws = m.WrittenSession(topic_id=topic.id, user_id=user.id, bank_id=item.id, level=item.level)
    db.add(ws)
    db.commit()
    return ws, item


def submit_written(db: Session, user: m.User, ws: m.WrittenSession, topic: m.Topic, text: str, provider: AIProvider) -> s.WrittenResult:
    if ws.score is not None and ws.progress_json:  # idempotent: a repeat submit changes nothing
        return s.WrittenResult(score=ws.score, passed=bool(ws.passed), feedback=ws.feedback or "",
                               progress=s.TopicProgress.model_validate(ws.progress_json))
    item = db.get(m.WrittenBank, ws.bank_id)
    if item is None:
        raise not_found()
    score, feedback = provider.mark_written(item.prompt, text, item.reference, list(item.keywords or []))
    score = max(0.0, min(1.0, float(score)))
    current = progress_of(topic)
    # Only apply the score when the topic is still at the level this question was asked at; otherwise report the result only.
    if ws.level == current.level:
        after = apply_written_score(current, score)
        store_progress(db, user.id, topic, after)
        sync_plan_steps(db, topic, after)
    else:
        after = current
    pv = progress_view(after)
    ws.text, ws.score, ws.passed, ws.feedback = text, score, score >= PASS_MARK, feedback
    ws.progress_json = pv.model_dump(by_alias=True)
    db.commit()
    return s.WrittenResult(score=score, passed=score >= PASS_MARK, feedback=feedback, progress=pv)
