"""Builders from ORM rows to API schemas (shared by routers)."""
from __future__ import annotations

from datetime import datetime

from sqlalchemy.orm import Session

from . import models as m
from . import schemas as s
from .auth import sign_image_token
from .config import Settings
from .services.learning.rules import TopicProgress, initial_progress, topic_status
from .services.storage import Storage


def iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def progress_of(topic: m.Topic) -> TopicProgress:
    p = topic.progress
    if p is None:
        return initial_progress()
    return TopicProgress(p.level, p.streak_correct, p.streak_wrong, p.unresolved_misconception, p.answered, p.complete)


def progress_view(p: TopicProgress) -> s.TopicProgress:
    return s.TopicProgress(level=p.level, streak_correct=p.streak_correct, streak_wrong=p.streak_wrong,
                           unresolved_misconception=p.unresolved_misconception, answered=p.answered, complete=p.complete)


def file_view(f: m.SubjectFile) -> s.SubjectFile:
    prog = s.FileProgress(done=f.progress_done, total=f.progress_total) if f.progress_total else None
    return s.SubjectFile(id=f.id, subject_id=f.subject_id, name=f.name, size_bytes=f.size_bytes, role=f.role, kind=f.kind,
                         pages=f.pages, stage=f.stage, progress=prog, detail=f.detail, error=f.error, created_at=iso(f.created_at))


def subject_view(sub: m.Subject) -> s.Subject:
    c = dict(strong=0, weak=0, in_progress=0, not_tested=0, topics=0)
    for t in sub.topics:
        if t.archived:
            continue
        c["topics"] += 1
        c[topic_status(progress_of(t))] += 1
    nxt = (f"{c['weak']} weak topic{'' if c['weak'] == 1 else 's'}" if c["weak"] else
           f"{c['not_tested']} topic{'' if c['not_tested'] == 1 else 's'} not tested" if c["not_tested"] else None)
    files = sub.files
    return s.Subject(
        id=sub.id, name=sub.name, exam_date=sub.exam_date, exam_type=sub.exam_type, created_at=iso(sub.created_at),
        counts=s.SubjectCounts(**c), next_action=nxt,
        files=s.SubjectFiles(total=len(files), processing=sum(f.stage not in ("done", "failed") for f in files),
                             failed=sum(f.stage == "failed" for f in files),
                             pages=sum(f.pages for f in files if f.stage != "failed")),
    )


def counted_pages(sub: m.Subject) -> int:
    """Ruling R7: only files that are not failed count toward the page cap."""
    return sum(f.pages for f in sub.files if f.stage != "failed")


def source_ref(src: m.Source | None) -> s.SourceRef | None:
    return s.SourceRef(source_id=src.id, label=src.label) if src else None


def topic_summary(t: m.Topic) -> s.TopicSummary:
    p = progress_of(t)
    return s.TopicSummary(id=t.id, subject_id=t.subject_id, title=t.title, priority=t.priority, unit_id=t.unit_id,
                          file_count=t.file_count, past_paper_count=t.past_paper_count, progress=progress_view(p),
                          status=topic_status(p))


PRIORITY_RANK = {"high": 0, "medium": 1, "low": 2}


def topics_response(sub: m.Subject) -> s.TopicsResponse:
    topics = sorted((t for t in sub.topics if not t.archived), key=lambda t: PRIORITY_RANK.get(t.priority, 1))
    return s.TopicsResponse(
        topics=[topic_summary(t) for t in topics],
        units=[s.Unit(id=u.id, name=u.name, order=u.order) for u in sub.units],
        missing_syllabus_topics=[s.MissingSyllabusTopic(unit_id=x.unit_id, title=x.title) for x in sub.missing if x.unit_id],
        ranking_version=sub.ranking_version or 0,
    )


def topic_detail(t: m.Topic) -> s.TopicDetail:
    notes = [s.NotePoint(html=n.html, source=source_ref(n.source)) for n in t.notes]
    defs = [s.Definition(term=d.term, text=d.text, source=source_ref(d.source)) for d in t.definitions]
    seen: dict[str, s.SourceRef] = {}
    for x in [n.source for n in t.notes] + [d.source for d in t.definitions]:
        if x and x.id not in seen:
            seen[x.id] = s.SourceRef(source_id=x.id, label=x.label)
    return s.TopicDetail(
        **topic_summary(t).model_dump(), notes=notes, definitions=defs, how_its_asked=t.how_its_asked,
        past_paper_questions=[s.PastPaperQuestion(paper=q.paper, year=q.year, text=q.text, marks=q.marks) for q in t.past_questions],
        sources=list(seen.values()),
    )


def source_view(src: m.Source, settings: Settings, storage: Storage) -> s.Source:
    url = ""
    if storage.resolve_image(src.image_path):
        url = f"/api/sources/{src.id}/image?t={sign_image_token(settings, src.id)}"
    return s.Source(id=src.id, file_name=src.file.name, locator=src.locator, image_url=url, caption=src.caption)


def plan_view(p: m.Plan) -> s.Plan:
    return s.Plan(id=p.id, subject_id=p.subject_id, minutes=p.minutes, created_at=iso(p.created_at),
                  steps=[s.PlanStep(id=x.id, topic_id=x.topic_id, title=x.title, minutes=x.minutes, label=x.label, done=x.done)
                         for x in p.steps])
