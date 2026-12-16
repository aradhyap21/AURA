"""Port of web/src/lib/learning/plan.ts."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class PlanInputTopic:
    id: str
    title: str
    priority: str  # high | medium | low
    status: str  # not_tested | weak | in_progress | strong
    has_misconception: bool = False


@dataclass(frozen=True)
class PlanStepDraft:
    topic_id: str
    minutes: int
    label: str


RANK = {
    "weak-high": 0, "not_tested-high": 1, "weak-medium": 2, "in_progress-high": 3,
    "not_tested-medium": 4, "in_progress-medium": 5, "weak-low": 6, "not_tested-low": 7, "in_progress-low": 8,
}


def _step_for(t: PlanInputTopic) -> tuple[int, str]:
    if t.status == "weak":
        return 35, "fix misconception" if t.has_misconception else "revise + re-quiz"
    if t.status == "not_tested":
        return 40, "read notes, then quiz"
    return 25, "quiz to Analyze"


def build_plan(topics: list[PlanInputTopic], minutes: int) -> list[PlanStepDraft]:
    remaining = min(480, max(15, minutes))
    ordered = sorted(
        ((i, t) for i, t in enumerate(topics) if t.status != "strong"),
        key=lambda it: (RANK[f"{it[1].status}-{it[1].priority}"], it[0]),
    )
    steps: list[PlanStepDraft] = []
    for _, t in ordered:
        m, label = _step_for(t)
        if remaining >= m:
            steps.append(PlanStepDraft(t.id, m, label))
            remaining -= m
        else:
            if remaining >= 15:
                steps.append(PlanStepDraft(t.id, remaining, label))
            break
    return steps
