"""Demo seed subject (port of web/src/mocks/seed) written as DB rows for a new user."""
from __future__ import annotations

import json
import re
from datetime import timedelta
from pathlib import Path

from sqlalchemy.orm import Session

from . import models as m
from .services.text import norm_title

DATA = Path(__file__).resolve().parent / "seed_data" / "os_seed.json"
UNIT_NAMES = ["Introduction, Processes & Threads", "CPU Scheduling & Synchronization", "Deadlocks", "Memory Management",
              "File Systems, I/O & Protection"]
MB = 1024 * 1024
# (name, MB, role, kind, pages, detail). Pages total well under the 300-page cap (ruling R7: 250 or fewer).
LECTURES = [f"Lecture {i} \u2014 {t}.pptx" for i, t in enumerate(
    ["Intro & Processes", "Threads", "Scheduling", "Synchronization", "Deadlocks", "Main Memory", "Virtual Memory",
     "File Systems", "I/O, Protection & Virtualization"], 1)]
G1, G2, QR = "Galvin Ch 5\u20137 (scanned).pdf", "Galvin Ch 8\u201310.pdf", "OS Quick Revision Notes.pdf"
FILES: list[tuple[str, float, str, str, int, str]] = [
    *[(n, 2.2 + i * 0.7, "material", "pptx", 12, "12 slides") for i, n in enumerate(LECTURES)],
    (G1, 18.4, "material", "pdf", 30, "30 pages \u00b7 scanned pages read with OCR"),
    (G2, 6.1, "material", "pdf", 26, "26 pages"),
    (QR, 1.3, "material", "pdf", 12, "12 pages"),
    ("OS End-sem 2024.pdf", 0.6, "past_paper", "pdf", 4, "Done \u00b7 31 questions found"),
    ("OS Mid-sem 2024.pdf", 0.4, "past_paper", "pdf", 3, "Done \u00b7 18 questions found"),
    ("OS End-sem 2023.pdf", 0.6, "past_paper", "pdf", 4, "Done \u00b7 29 questions found"),
    ("OS Mid-sem 2023.pdf", 0.4, "past_paper", "pdf", 3, "Done \u00b7 16 questions found"),
    ("Syllabus \u2014 CS301.docx", 0.05, "syllabus", "docx", 2, "Done \u00b7 5 units found"),
]


def _plain(html: str) -> str:
    return re.sub(r"<[^>]+>", "", html)


def seed_demo_subject(db: Session, user_id: str) -> m.Subject:
    data = json.loads(DATA.read_text(encoding="utf-8"))
    now = m.utcnow()
    sub = m.Subject(user_id=user_id, name="Operating Systems", exam_date=(now + timedelta(days=2)).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
                    exam_type="End-semester", ranking_version=1, created_at=now)
    db.add(sub)
    db.flush()

    files: dict[str, m.SubjectFile] = {}
    for name, mb, role, kind, pages, detail in FILES:
        f = m.SubjectFile(subject_id=sub.id, name=name, size_bytes=round(mb * MB), role=role, kind=kind, pages=pages,
                          stage="done", detail=detail, created_at=now)
        db.add(f)
        files[name] = f
    db.add(m.SubjectFile(subject_id=sub.id, name="Lab-manual-scan.pdf", size_bytes=round(9.8 * MB), role="material", kind="pdf",
                         pages=40, stage="failed", detail="Failed", error="We couldn't read this scan. The pages may be too blurry.",
                         created_at=now))
    db.flush()

    units = []
    for i, name in enumerate(UNIT_NAMES, 1):
        u = m.Unit(subject_id=sub.id, name=name, order=i)
        db.add(u)
        units.append(u)
    db.flush()
    db.add(m.MissingSyllabusTopic(subject_id=sub.id, unit_id=units[4].id, title="Disk scheduling (Unit 5)"))

    sources: dict[str, m.Source] = {}
    for key, d in data["sources"].items():
        src = m.Source(file_id=files[d["fileName"]].id, topic_id=None, locator=d["locator"], label=d["label"],
                       image_path=f"static:slides/{d['svg']}.svg", caption=d["caption"])
        db.add(src)
        sources[key] = src
    db.flush()

    def sid(key: str | None) -> str | None:
        return sources[key].id if key else None

    for spec in data["topics"]:
        notes_plain = [_plain(n[0]) for n in spec["notes"]]
        rem = spec["remediation"]
        t = m.Topic(
            subject_id=sub.id, unit_id=units[spec["unit"] - 1].id, title=spec["title"], norm_title=norm_title(spec["title"]),
            priority=spec["priority"], file_count=spec["fileCount"], past_paper_count=len(spec.get("past", [])), origin="seed",
            how_its_asked=spec.get("howItsAsked"),
            source_text=" ".join(notes_plain + [f"{d[0]}: {d[1]}" for d in spec["defs"]]),
            remediation_json={"severity": rem["severity"], "explanation": rem["explanation"], "misconception": rem["misconception"],
                              "requizLevel": rem["requizLevel"],
                              "steps": [{"title": a, "description": b} for a, b in rem["steps"]]},
        )
        db.add(t)
        db.flush()
        p = spec.get("progress") or {}
        db.add(m.TopicProgressRow(
            topic_id=t.id, user_id=user_id, level=p.get("level", 1), streak_correct=p.get("streakCorrect", 0),
            streak_wrong=p.get("streakWrong", 0), unresolved_misconception=p.get("unresolvedMisconception", False),
            answered=p.get("answered", 0), complete=p.get("complete", False)))
        for i, (html, key) in enumerate(spec["notes"]):
            db.add(m.NotePoint(topic_id=t.id, order=i, html=html, source_id=sid(key)))
        for i, (term, text, key) in enumerate(spec["defs"]):
            db.add(m.Definition(topic_id=t.id, order=i, term=term, text=text, source_id=sid(key)))
        for paper, year, text, marks in spec.get("past", []):
            db.add(m.PastPaperQuestion(topic_id=t.id, paper=paper, year=year, text=text, marks=marks))
        for level, text, options, correct, expl, key in spec["mcq"]:
            db.add(m.QuestionBank(topic_id=t.id, level=level, text=text, options=options, correct_index=correct,
                                  explanation=expl, source_id=sid(key)))
        ref = " ".join(notes_plain[:3])
        for level, prompt, hint, kws in spec["written"]:
            db.add(m.WrittenBank(topic_id=t.id, level=level, prompt=prompt, hint=hint, reference=ref, keywords=kws))
    db.flush()
    return sub
