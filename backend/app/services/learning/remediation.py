"""Remediation for a topic: stored text when present (seed), otherwise a template built from the old pipeline's thresholds."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from ... import models as m
from ... import schemas as s
from ...views import progress_of
from .rules import BLOOM_NAMES

# research/pipeline_v1/remediation_service.py: critical if mastery < 0.4 or misconception > 0.6, weak if mastery < 0.65.
STEPS = {
    "critical": ["review_note", "definition_drill", "example_problem", "active_recall", "bloom_l1_question", "bloom_l2_question"],
    "weak": ["review_note", "example_problem", "active_recall", "bloom_l2_question", "bloom_l3_question"],
    "moderate": ["example_problem", "active_recall", "bloom_l3_question", "bloom_l4_question"],
}
LABELS = {
    "review_note": ("Review the notes", "Re-read the structured notes for this topic."),
    "definition_drill": ("Definition drill", "Memorise the key definitions and terms."),
    "example_problem": ("Worked example", "Study a solved example step by step."),
    "active_recall": ("Active recall", "Close the notes and write down what you remember."),
    "bloom_l1_question": ("Remember question", "Answer a basic recall question."),
    "bloom_l2_question": ("Understand question", "Explain the idea in your own words."),
    "bloom_l3_question": ("Apply question", "Solve an application problem."),
    "bloom_l4_question": ("Analyze question", "Compare, contrast or break down the idea."),
}


def severity_for(level: int, misconception: bool) -> str:
    mastery = (level - 1) / 5  # level 1..6 -> 0.0..1.0
    if mastery < 0.4 or misconception:
        return "critical"
    return "weak" if mastery < 0.65 else "moderate"


def latest_misconception_text(db: Session, user_id: str, topic_id: str) -> str | None:
    rows = db.execute(
        select(m.QuestionBank.text).join(m.QuizAnswer, m.QuizAnswer.question_id == m.QuestionBank.id)
        .join(m.QuizSession, m.QuizSession.id == m.QuizAnswer.session_id)
        .where(m.QuizSession.topic_id == topic_id, m.QuizSession.user_id == user_id, m.QuizAnswer.misconception.is_(True))
        .order_by(m.QuizSession.created_at.desc(), m.QuizAnswer.position.desc()).limit(1)).first()
    return rows[0] if rows else None


def build_remediation(db: Session, user: m.User, topic: m.Topic) -> s.Remediation:
    p = progress_of(topic)
    stored = topic.remediation_json or {}
    misconception = None
    if p.unresolved_misconception:
        misconception = latest_misconception_text(db, user.id, topic.id) or stored.get("misconception")
    if stored.get("steps"):
        severity, explanation = stored["severity"], stored["explanation"]
        steps = [s.RemediationStep(id=f"{topic.id}_r{i + 1}", title=x["title"], description=x["description"])
                 for i, x in enumerate(stored["steps"])]
    else:
        severity = severity_for(p.level, p.unresolved_misconception)
        level_name = BLOOM_NAMES.get(p.level, "Remember")
        explanation = (f"You are at the {level_name} level on {topic.title}"
                       + (" and a confident answer was wrong, so one idea needs fixing first." if p.unresolved_misconception
                          else ". A short, focused pass will move you up."))
        steps = [s.RemediationStep(id=f"{topic.id}_r{i + 1}", title=LABELS[k][0], description=LABELS[k][1])
                 for i, k in enumerate(STEPS[severity])]
    return s.Remediation(topic_id=topic.id, severity=severity, explanation=explanation, misconception=misconception,
                         steps=steps, requiz_level=p.level)
