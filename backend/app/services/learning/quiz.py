"""Quiz and placement sessions, ported from web/src/mocks/quiz.ts (with rulings R6 and R9)."""
from __future__ import annotations

import threading
from collections import OrderedDict

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from ... import models as m
from ... import schemas as s
from ...errors import ApiError, invalid, not_found
from ...views import progress_of, progress_view, source_ref
from ..ai.base import AIProvider
from ..processing.generation import top_up_pool
from .rules import TopicProgress, apply_mcq_answer, initial_progress, is_misconception, placement_level, topic_status

TOTAL = {"quiz": 10, "placement": 4}
UNSEEN_MIN = 3  # top the pool up from the provider when fewer unseen questions than this remain


class _Tried:
    """(topic, level) -> bank size at the last top-up attempt. Thread-safe and bounded (oldest entries drop first)."""

    def __init__(self, cap: int = 2048):
        self._d: OrderedDict[tuple[str, int], int] = OrderedDict()
        self._lock, self._cap = threading.Lock(), cap

    def get(self, key: tuple[str, int]) -> int | None:
        with self._lock:
            return self._d.get(key)

    def __setitem__(self, key: tuple[str, int], value: int) -> None:
        with self._lock:
            self._d[key] = value
            self._d.move_to_end(key)
            while len(self._d) > self._cap:
                self._d.popitem(last=False)


_TRIED = _Tried()


def cap4(level: int) -> int:
    return min(level, 4)


def progress_row(db: Session, user_id: str, topic: m.Topic) -> m.TopicProgressRow:
    if topic.progress is None:
        topic.progress = m.TopicProgressRow(topic_id=topic.id, user_id=user_id)
        db.flush()
    return topic.progress


def sync_plan_steps(db: Session, topic: m.Topic, p: TopicProgress) -> None:
    """Spec 4.3: the plan updates as quiz results come in. Steps for a topic that is no longer weak or not tested become done."""
    if topic_status(p) in ("weak", "not_tested"):
        return
    for step in db.scalars(select(m.PlanStep).join(m.Plan, m.PlanStep.plan_id == m.Plan.id).where(
            m.Plan.subject_id == topic.subject_id, m.PlanStep.topic_id == topic.id, m.PlanStep.done.is_(False))):
        step.done = True


def store_progress(db: Session, user_id: str, topic: m.Topic, p: TopicProgress) -> None:
    r = progress_row(db, user_id, topic)
    r.level, r.streak_correct, r.streak_wrong = p.level, p.streak_correct, p.streak_wrong
    r.unresolved_misconception, r.answered, r.complete = p.unresolved_misconception, p.answered, p.complete
    db.flush()


# ---- question selection ---------------------------------------------------------------------

def _bank(db: Session, topic_id: str) -> list[m.QuestionBank]:
    return list(db.scalars(select(m.QuestionBank).where(m.QuestionBank.topic_id == topic_id)
                           .order_by(m.QuestionBank.used_count, m.QuestionBank.id)))


def _pool(bank: list[m.QuestionBank], level: int) -> list[m.QuestionBank]:
    pool = [q for q in bank if q.level == level]
    lower = level - 1
    while not pool and lower >= 1:
        pool = [q for q in bank if q.level == lower]
        lower -= 1
    return pool or bank


def pick_question(db: Session, topic: m.Topic, level: int, exclude: list[str], provider: AIProvider) -> m.QuestionBank:
    """A question at `level` not in `exclude`; fresh ones first, then cycle once the pool is exhausted (R6)."""
    bank = _bank(db, topic.id)
    pool = _pool(bank, level)
    if 1 <= level <= 4 and len([q for q in pool if q.level == level and q.id not in exclude]) < UNSEEN_MIN:
        key = (topic.id, level)
        if _TRIED.get(key) != len(bank):
            top_up_pool(db, topic, level, provider)
            bank = _bank(db, topic.id)
            _TRIED[key] = len(bank)
            pool = _pool(bank, level)
    if not pool:
        raise ApiError(404, "not_found", "This topic has no questions yet.")
    fresh = [q for q in pool if q.id not in exclude]
    if fresh:
        q = fresh[0]
    else:
        stable = sorted(pool, key=lambda x: x.id)
        q = stable[len([i for i in exclude if any(p.id == i for p in pool)]) % len(stable)]
    q.used_count += 1
    return q


# ---- views ----------------------------------------------------------------------------------

def question_view(q: m.QuestionBank) -> s.QuizQuestion:
    return s.QuizQuestion(id=q.id, level=q.level, text=q.text, options=list(q.options))


def record_view(a: m.QuizAnswer) -> s.AnswerRecord:
    return s.AnswerRecord(question_id=a.question_id, option_index=a.option_index, confidence=a.confidence, correct=a.correct,
                          misconception=a.misconception)


def session_view(db: Session, qs: m.QuizSession, topic: m.Topic) -> s.QuizSession:
    current = None
    if not qs.finished and qs.current_question_id:
        cq = db.get(m.QuestionBank, qs.current_question_id)
        current = question_view(cq) if cq else None
    summary = None
    if qs.finished:
        summary = s.QuizSummary(start_level=qs.start_level, end_level=qs.end_level or qs.start_level,
                                misconceptions=qs.misconceptions, written_available=qs.written_available)
    return s.QuizSession(id=qs.id, topic_id=qs.topic_id, mode=qs.mode, total=qs.total, index=len(qs.answers), current=current,
                         answers=[record_view(a) for a in qs.answers], progress=progress_view(progress_of(topic)),
                         finished=qs.finished, summary=summary)


# ---- lifecycle ------------------------------------------------------------------------------

def active_session(db: Session, user_id: str, topic_id: str) -> m.QuizSession | None:
    return db.scalar(select(m.QuizSession).where(m.QuizSession.topic_id == topic_id, m.QuizSession.user_id == user_id,
                                                 m.QuizSession.finished.is_(False)).order_by(m.QuizSession.created_at.desc()))


def start_session(db: Session, user: m.User, topic: m.Topic, mode: str, provider: AIProvider) -> tuple[m.QuizSession, bool]:
    """Returns (session, created). Same mode resumes (200); another mode is a 409 (R9)."""
    active = active_session(db, user.id, topic.id)
    if active:
        if active.mode != mode:
            raise ApiError(409, "invalid", "You have a quiz in progress for this topic. Resume it first.")
        return active, False
    progress = progress_of(topic)
    first = pick_question(db, topic, 1 if mode == "placement" else cap4(progress.level), [], provider)
    qs = m.QuizSession(topic_id=topic.id, user_id=user.id, mode=mode, total=TOTAL[mode], idx=0, current_question_id=first.id,
                       start_level=progress.level)
    db.add(qs)
    try:
        db.flush()
    except IntegrityError:  # a parallel start won (partial unique index on active sessions): resume that one
        db.rollback()
        active = active_session(db, user.id, topic.id)
        if active is None:
            raise
        if active.mode != mode:
            raise ApiError(409, "invalid", "You have a quiz in progress for this topic. Resume it first.")
        return active, False
    return qs, True


def _bad() -> ApiError:
    return invalid("Choose an answer and how sure you are.")


def submit_answer(db: Session, user: m.User, qs: m.QuizSession, topic: m.Topic, body: dict, provider: AIProvider) -> s.AnswerResult:
    qid = body.get("questionId")
    opt, conf = body.get("optionIndex"), body.get("confidence")
    # R6: a replay is a question answered earlier that is no longer the current one; the current question is always new.
    if qs.current_question_id != qid:
        prior = next((a for a in reversed(qs.answers) if a.question_id == qid), None)
        if prior is not None and prior.result_json:
            return s.AnswerResult.model_validate(prior.result_json)
    isint = lambda v: isinstance(v, int) and not isinstance(v, bool)  # noqa: E731
    if not isint(opt) or not 0 <= opt <= 3 or not isint(conf) or not 1 <= conf <= 5:
        raise _bad()
    if qs.finished or qs.current_question_id != qid:
        raise invalid("That question is not the current one.")
    question = db.get(m.QuestionBank, qid)
    if question is None:
        raise invalid("That question is not the current one.")
    correct = opt == question.correct_index
    mis = is_misconception(correct, conf)
    before = progress_of(topic)
    # Compare-and-swap on the session: only the request that still sees the expected idx and question may apply progress.
    position = len(qs.answers)
    try:
        won = db.execute(update(m.QuizSession).where(
            m.QuizSession.id == qs.id, m.QuizSession.idx == qs.idx, m.QuizSession.current_question_id == qid,
            m.QuizSession.finished.is_(False)).values(idx=qs.idx + 1)).rowcount == 1
    except OperationalError:  # SQLite: another writer got in first (stale snapshot or lock)
        won = False
    if not won:
        return _lost_race(db, qs, qid)
    row = m.QuizAnswer(session_id=qs.id, question_id=qid, position=position, option_index=opt, confidence=conf,
                       correct=correct, misconception=mis)
    qs.answers.append(row)
    n = len(qs.answers)
    after = before
    if qs.mode == "quiz":
        after = apply_mcq_answer(before, correct, conf)
        store_progress(db, user.id, topic, after)
        finished = n >= qs.total or after.level >= 5
    else:
        finished = n >= qs.total
        if finished:
            res = [{"level": i + 1, "correct": a.correct, "confidence": a.confidence} for i, a in enumerate(qs.answers)]
            after = TopicProgress(level=placement_level(res), answered=qs.total,
                                  unresolved_misconception=any(a.misconception for a in qs.answers))
            store_progress(db, user.id, topic, after)
    qs.idx = n
    if finished:
        qs.finished, qs.current_question_id = True, None
        qs.end_level = after.level
        qs.misconceptions = sum(a.misconception for a in qs.answers)
        qs.written_available = after.level >= 5 and not after.complete
        sync_plan_steps(db, topic, after)
    else:
        level = n + 1 if qs.mode == "placement" else cap4(after.level)
        nxt = pick_question(db, topic, level, [a.question_id for a in qs.answers], provider)
        qs.current_question_id = nxt.id
    db.flush()
    result = s.AnswerResult(
        record=record_view(row), correct_index=question.correct_index, explanation=question.explanation,
        source=source_ref(question.source), progress=progress_view(after),
        level_changed="up" if after.level > before.level else "down" if after.level < before.level else None,
        session=session_view(db, qs, topic))
    row.result_json = result.model_dump(by_alias=True, mode="json")
    try:
        db.commit()
    except IntegrityError:  # (session, position) already taken: a parallel submit committed first
        return _lost_race(db, qs, qid)
    return result


def _lost_race(db: Session, qs: m.QuizSession, qid: str) -> s.AnswerResult:
    """A parallel submit of the same question won. Undo ours and replay the stored result (R6), else 400."""
    db.rollback()
    db.refresh(qs)
    prior = next((a for a in reversed(qs.answers) if a.question_id == qid), None)
    if prior is not None and prior.result_json:
        return s.AnswerResult.model_validate(prior.result_json)
    raise invalid("That question is not the current one.")
