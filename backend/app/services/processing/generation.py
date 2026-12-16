"""AI content generation for a topic: notes, definitions, question pools, written prompts, sources."""
from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from ...models import Definition, NotePoint, QuestionBank, Source, SubjectFile, Topic, WrittenBank
from ..ai.base import AIProvider
from ..storage import Storage
from ..text import content_tokens, stem
from .segment import Draft, Ev

log = logging.getLogger("aura.processing")
POOL_SIZE = 6
MAX_TEXT = 7000


def best_ev(evs: list[Ev], text: str | None) -> Ev | None:
    if not evs or not text:
        return evs[0] if evs else None
    for e in evs:
        if e.sentence == text:
            return e
    want = {stem(t) for t in content_tokens(text)}
    best, n = None, 0
    for e in evs:
        o = len(want & {stem(t) for t in content_tokens(e.sentence)})
        if o > n:
            best, n = e, o
    return best


def get_source(db: Session, topic: Topic, ev: Ev | None, files: dict[str, SubjectFile], storage: Storage) -> Source | None:
    if ev is None or ev.file_id not in files:
        return None
    f = files[ev.file_id]
    locator = ev.chunk["locator"]
    found = db.scalar(select(Source).where(Source.file_id == f.id, Source.topic_id == topic.id, Source.locator == locator))
    if found:
        return found
    image = None
    if f.kind == "pdf" and ev.chunk.get("page"):
        image = storage.render_pdf_page(f.storage_path, ev.chunk["page"])
    elif f.kind == "image" and f.storage_path:
        image = f.storage_path
    stem_name = f.name.rsplit(".", 1)[0]
    label = f"{stem_name[:16].strip()} \u00b7 {ev.chunk['short']}"
    src = Source(file_id=f.id, topic_id=topic.id, locator=locator, label=label, image_path=image, caption=None)
    db.add(src)
    db.flush()
    return src


def existing_texts(db: Session, topic: Topic, level: int) -> set[str]:
    rows = db.scalars(select(QuestionBank).where(QuestionBank.topic_id == topic.id, QuestionBank.level == level))
    return {q.text + "\u0000" + q.options[q.correct_index] for q in rows}


def top_up_pool(db: Session, topic: Topic, level: int, provider: AIProvider, n: int = POOL_SIZE,
                evs: list[Ev] | None = None, files: dict[str, SubjectFile] | None = None, storage: Storage | None = None) -> int:
    """Add up to n new questions at a level (1..4). Returns how many were added. Never raises."""
    try:
        items = provider.generate_mcqs((topic.source_text or "")[:MAX_TEXT], level, n, topic.title)
    except Exception as e:  # noqa: BLE001
        log.warning("question generation failed: %s", e)
        return 0
    have = existing_texts(db, topic, level)
    added = 0
    for q in items:
        key = q.text + "\u0000" + (q.options[q.correct_index] if 0 <= q.correct_index < len(q.options) else "")
        if key in have or len(q.options) != 4 or not 0 <= q.correct_index < 4:
            continue
        src = get_source(db, topic, best_ev(evs or [], q.evidence), files or {}, storage) if evs and storage else None
        db.add(QuestionBank(topic_id=topic.id, level=level, text=q.text, options=list(q.options), correct_index=q.correct_index,
                            explanation=q.explanation, source_id=src.id if src else None))
        have.add(key)
        added += 1
    db.flush()
    return added


def top_up_written(db: Session, topic: Topic, level: int, provider: AIProvider) -> int:
    try:
        w = provider.generate_written((topic.source_text or "")[:MAX_TEXT], level, topic.title)
    except Exception as e:  # noqa: BLE001
        log.warning("written generation failed: %s", e)
        return 0
    have = set(db.scalars(select(WrittenBank.prompt).where(WrittenBank.topic_id == topic.id, WrittenBank.level == level)))
    if w.prompt in have:
        return 0
    db.add(WrittenBank(topic_id=topic.id, level=level, prompt=w.prompt, hint=w.hint, reference=w.reference, keywords=w.keywords))
    db.flush()
    return 1


def generate_for_topic(db: Session, topic: Topic, draft: Draft, provider: AIProvider, files: dict[str, SubjectFile],
                       storage: Storage) -> None:
    """(Re)generate notes, definitions, question pools and written prompts for a new or changed topic."""
    topic.source_text = draft.text[:20000]
    text = draft.text[:MAX_TEXT]
    try:
        notes = provider.generate_notes(text, topic.title)
    except Exception as e:  # noqa: BLE001
        log.warning("notes generation failed: %s", e)
        from ..ai.heuristic import HeuristicProvider

        notes = HeuristicProvider().generate_notes(text, topic.title)
    for row in list(topic.notes) + list(topic.definitions):
        db.delete(row)
    db.flush()
    db.expire(topic, ["notes", "definitions"])
    for i, n in enumerate(notes.notes):
        src = get_source(db, topic, best_ev(draft.evs, n.evidence), files, storage)
        db.add(NotePoint(topic_id=topic.id, order=i, html=n.html, source_id=src.id if src else None))
    for i, d in enumerate(notes.definitions):
        src = get_source(db, topic, best_ev(draft.evs, d.evidence or d.text), files, storage)
        db.add(Definition(topic_id=topic.id, order=i, term=d.term, text=d.text, source_id=src.id if src else None))
    topic.how_its_asked = notes.how_its_asked
    db.flush()
    for level in (1, 2, 3, 4):
        top_up_pool(db, topic, level, provider, POOL_SIZE, draft.evs, files, storage)
    for level in (5, 6):
        top_up_written(db, topic, level, provider)
