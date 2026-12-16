"""Rebuild a subject's topics from all processed files (design section 6)."""
from __future__ import annotations

import math
import re
from collections import defaultdict

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ...models import (MissingSyllabusTopic, PastPaperQuestion, Subject, SubjectFile, Topic, TopicProgressRow, Unit,
                       utcnow)
from ..ai.base import AIProvider
from ..storage import Storage
from ..text import Terms, content_tokens, norm_title, stem, title_similarity
from .generation import generate_for_topic
from .segment import Draft, match_topic, parse_syllabus, segment, semantic_topics, split_questions

BUILD_STAGE = "diagrams"  # non-final stage of a file whose subject is being rebuilt; its text already counts
PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2}
_LEVELS = ["low", "medium", "high"]


def _joined(f: SubjectFile) -> str:
    return "\n".join(c["text"] for c in (f.chunks_json or []))


def _assign_priorities(drafts: list[Draft], past_counts: list[int]) -> list[str]:
    n = len(drafts)
    order = sorted(range(n), key=lambda i: -drafts[i].words)
    high_n, med_n = max(1, math.ceil(0.2 * n)), math.ceil(0.55 * n)
    prio = ["low"] * n
    for rank, i in enumerate(order):
        prio[i] = "high" if rank < high_n else "medium" if rank < med_n else "low"
    for i in range(n):
        if past_counts[i] >= 4:
            prio[i] = "high"
        elif past_counts[i] >= 2:
            prio[i] = _LEVELS[min(2, _LEVELS.index(prio[i]) + 1)]
    return prio


def rebuild_subject(db: Session, subject: Subject, provider: AIProvider, storage: Storage) -> bool:
    """Returns True when the topic list changed (ranking_version was bumped)."""
    files = [f for f in subject.files if f.stage in ("done", BUILD_STAGE) and f.chunks_json]
    files_by_id = {f.id: f for f in subject.files}
    materials = [f for f in files if f.role == "material"]
    papers = [f for f in files if f.role == "past_paper"]
    syllabi = [f for f in files if f.role == "syllabus"]

    inputs = [(f.id, f.chunks_json) for f in materials]
    drafts = segment(inputs) if inputs else []
    if len(drafts) <= 1 and inputs:
        drafts = semantic_topics(inputs) or drafts

    # past papers -> topics
    kw = [(d.title, {stem(w) for w in content_tokens(d.title + " " + " ".join(d.keywords))}) for d in drafts]
    past: dict[int, list[tuple[str, str | None, str, int | None]]] = defaultdict(list)
    for f in papers:
        year = re.search(r"(?:19|20)\d{2}", f.name)
        paper = f.name.rsplit(".", 1)[0]
        for text, marks in split_questions(_joined(f)):
            i = match_topic(text, kw)
            if i is not None:
                past[i].append((paper, year.group(0) if year else None, text, marks))
    prios = _assign_priorities(drafts, [len(past[i]) for i in range(len(drafts))])

    # match drafts to existing processed topics (stable ids)
    existing = [t for t in subject.topics if t.origin == "processed"]
    before_visible = {t.id: (t.priority, t.content_hash) for t in subject.topics if not t.archived}
    pairs = sorted(((title_similarity(d.title, t.title), di, ti) for di, d in enumerate(drafts) for ti, t in enumerate(existing)),
                   reverse=True)
    match: dict[int, Topic] = {}
    used: set[int] = set()
    for sim, di, ti in pairs:
        if sim >= 0.8 and di not in match and ti not in used:
            match[di] = existing[ti]
            used.add(ti)

    to_generate: list[tuple[Topic, Draft]] = []
    topics_by_draft: list[Topic] = []
    for di, d in enumerate(drafts):
        h = d.hash()
        t = match.get(di)
        if t is None:
            t = Topic(subject_id=subject.id, title=d.title, norm_title=norm_title(d.title), origin="processed",
                      created_at=utcnow())
            db.add(t)
            db.flush()
            db.add(TopicProgressRow(topic_id=t.id, user_id=subject.user_id))
            to_generate.append((t, d))
        elif t.content_hash != h or t.archived:
            to_generate.append((t, d))
        t.archived = False
        t.priority = prios[di]
        t.base_score = float(d.words)
        t.file_count = len({e.file_id for e in d.evs})
        t.past_paper_count = len(past[di])
        t.content_hash = h
        topics_by_draft.append(t)
    for ti, t in enumerate(existing):
        if ti not in used:
            t.archived = True
    db.flush()

    # past paper question rows
    pids = [t.id for t in existing] + [t.id for t in topics_by_draft]
    if pids:
        db.execute(delete(PastPaperQuestion).where(PastPaperQuestion.topic_id.in_(set(pids))))
    for di, t in enumerate(topics_by_draft):
        for paper, year, text, marks in past[di]:
            db.add(PastPaperQuestion(topic_id=t.id, paper=paper, year=year, text=text, marks=marks))

    # syllabus -> units and missing topics
    if syllabi:
        parsed = [u for f in syllabi for u in parse_syllabus(_joined(f))]
        db.execute(delete(MissingSyllabusTopic).where(MissingSyllabusTopic.subject_id == subject.id))
        for t in subject.topics:
            t.unit_id = None
        db.execute(delete(Unit).where(Unit.subject_id == subject.id))
        db.flush()
        visible = [t for t in subject.topics if not t.archived]
        vkw = [(t.title, {stem(w) for w in content_tokens(t.title + " " + (t.source_text or "")[:600])}) for t in visible]
        for order, (name, items) in enumerate(parsed, 1):
            unit = Unit(subject_id=subject.id, name=name[:300], order=order)
            db.add(unit)
            db.flush()
            for item in items:
                i = match_topic(item, [(a, {k for k in kws}) for a, kws in vkw], min_overlap=1, min_ratio=0.5)
                if i is not None:
                    if visible[i].unit_id is None:
                        visible[i].unit_id = unit.id
                else:
                    db.add(MissingSyllabusTopic(subject_id=subject.id, unit_id=unit.id, title=item[:300]))
    db.flush()

    # generate content for new or changed topics
    for t, d in to_generate:
        generate_for_topic(db, t, d, provider, files_by_id, storage)
        db.commit()

    db.refresh(subject)
    after_visible = {t.id: (t.priority, t.content_hash) for t in subject.topics if not t.archived}
    changed = after_visible != before_visible
    if changed:
        subject.ranking_version = (subject.ranking_version or 0) + 1
    db.commit()
    return changed
