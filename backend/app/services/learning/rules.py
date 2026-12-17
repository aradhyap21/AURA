"""Port of web/src/lib/learning/rules.ts."""
from __future__ import annotations

from dataclasses import dataclass, replace

BLOOM_NAMES = {1: "Remember", 2: "Understand", 3: "Apply", 4: "Analyze", 5: "Evaluate", 6: "Create"}
PASS_MARK = 0.7  # written answers at or above this score pass (ruling R8)
CONFIDENCE_LABELS = {1: "Guessing", 2: "Unsure", 3: "Fairly", 4: "Sure", 5: "Certain"}


@dataclass(frozen=True)
class TopicProgress:
    level: int = 1
    streak_correct: int = 0
    streak_wrong: int = 0
    unresolved_misconception: bool = False
    answered: int = 0
    complete: bool = False


def initial_progress() -> TopicProgress:
    return TopicProgress()


def is_confident(c: int) -> bool:
    return c >= 3


def is_misconception(correct: bool, c: int) -> bool:
    return (not correct) and c >= 4


def apply_mcq_answer(p: TopicProgress, correct: bool, confidence: int) -> TopicProgress:
    n = replace(p, answered=p.answered + 1)
    if correct:
        if not is_confident(confidence):
            return replace(n, streak_correct=0, streak_wrong=0)
        n = replace(n, streak_correct=p.streak_correct + 1, streak_wrong=0, unresolved_misconception=False)
        if n.streak_correct == 2 and p.level <= 4:
            n = replace(n, level=p.level + 1, streak_correct=0, streak_wrong=0)
        return n
    n = replace(n, streak_wrong=p.streak_wrong + 1, streak_correct=0)
    if is_misconception(False, confidence):
        n = replace(n, unresolved_misconception=True)
    if n.streak_wrong == 2:
        if 2 <= p.level <= 4:
            n = replace(n, level=p.level - 1)
        n = replace(n, streak_wrong=0, streak_correct=0)
    return n


def apply_written_score(p: TopicProgress, score: float) -> TopicProgress:
    if p.level < 5:
        return p
    n = replace(p, answered=p.answered + 1)
    if score >= PASS_MARK:
        if p.level == 5:
            n = replace(n, level=6)
        else:
            n = replace(n, complete=True)
    return n


def placement_level(results: list[dict]) -> int:
    """results: [{level, correct, confidence}] in level order."""
    passes = 0
    for r in results:
        if r["level"] == passes + 1 and r["correct"] and is_confident(r["confidence"]):
            passes += 1
        else:
            break
    return min(passes + 1, 5)


def topic_status(p: TopicProgress) -> str:
    if p.answered == 0:
        return "not_tested"
    if p.unresolved_misconception or p.level <= 2:
        return "weak"
    if p.level == 3:
        return "in_progress"
    return "strong"
