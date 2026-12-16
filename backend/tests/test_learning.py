"""Ported from web/tests/unit/learning/{rules,plan,limits}.test.ts (same cases and values)."""
from dataclasses import replace

from backend.app.services.learning.limits import LIMITS, check_file, rejection_message
from backend.app.services.learning.plan import PlanInputTopic, build_plan
from backend.app.services.learning.rules import (
    TopicProgress, apply_mcq_answer, apply_written_score, initial_progress, placement_level, topic_status,
)


def at(level: int, **extra) -> TopicProgress:
    return replace(initial_progress(), level=level, **extra)


def ans(p, correct, conf):
    return apply_mcq_answer(p, correct, conf)


# rules
def test_two_confident_correct_raise_level():
    p = ans(ans(at(2), True, 4), True, 4)
    assert (p.level, p.streak_correct, p.streak_wrong, p.answered) == (3, 0, 0, 2)


def test_unconfident_correct_breaks_streak():
    assert ans(ans(at(2), True, 2), True, 4).level == 2


def test_confident_wrong_is_misconception_even_at_level_4():
    p = ans(at(4), False, 5)
    assert p.unresolved_misconception
    assert topic_status(p) == "weak"


def test_later_confident_correct_clears_misconception():
    assert not ans(ans(at(4), False, 5), True, 3).unresolved_misconception


def test_two_wrongs_at_level_1_stay():
    assert ans(ans(at(1), False, 1), False, 1).level == 1


def test_two_wrongs_at_level_3_drop():
    p = ans(ans(at(3), False, 1), False, 1)
    assert p.level == 2 and p.streak_wrong == 0


def test_level_4_reaches_5():
    assert ans(ans(at(4), True, 3), True, 3).level == 5


def test_mcq_never_changes_level_5_plus():
    assert ans(ans(at(5), True, 5), True, 5).level == 5
    assert ans(ans(at(5), False, 1), False, 1).level == 5


def test_written():
    assert apply_written_score(at(5), 0.7).level == 6
    assert apply_written_score(at(6), 0.9).complete
    p = apply_written_score(at(5), 0.69)
    assert p.level == 5 and p.answered == 1
    assert apply_written_score(at(3), 1.0).level == 3


def test_placement_level():
    r = lambda level, correct, conf: {"level": level, "correct": correct, "confidence": conf}  # noqa: E731
    assert placement_level([r(1, True, 4), r(2, True, 3), r(3, False, 4), r(4, True, 5)]) == 3
    assert placement_level([r(i, True, 4) for i in (1, 2, 3, 4)]) == 5
    assert placement_level([r(1, True, 2)]) == 1


def test_topic_status():
    assert topic_status(initial_progress()) == "not_tested"
    assert topic_status(at(2, answered=1)) == "weak"
    assert topic_status(at(3, answered=1)) == "in_progress"
    assert topic_status(at(4, answered=1)) == "strong"


# plan
def t(id, priority, status, mis=False):
    return PlanInputTopic(id, id, priority, status, mis)


TOPICS = [t("strong-high", "high", "strong"), t("nt-high", "high", "not_tested"),
          t("weak-high", "high", "weak", True), t("weak-med", "medium", "weak")]


def steps(plan):
    return [(s.topic_id, s.minutes, s.label) for s in plan]


def test_plan_orders_and_drops_strong():
    plan = build_plan(TOPICS, 120)
    assert steps(plan) == [("weak-high", 35, "fix misconception"), ("nt-high", 40, "read notes, then quiz"),
                           ("weak-med", 35, "revise + re-quiz")]
    assert sum(s.minutes for s in plan) == 110


def test_plan_125_three_steps():
    assert len(build_plan(TOPICS, 125)) == 3


def test_plan_30_trimmed():
    assert steps(build_plan(TOPICS, 30)) == [("weak-high", 30, "fix misconception")]


def test_plan_clamps_5_to_15():
    assert steps(build_plan(TOPICS, 5)) == [("weak-high", 15, "fix misconception")]


def test_plan_in_progress():
    assert steps(build_plan([t("x", "low", "in_progress")], 60)) == [("x", 25, "quiz to Analyze")]


# limits
def test_limits():
    assert check_file("a.exe", 1, 0) == "unsupported_type"
    assert check_file("A.PDF", 50 * 1024 * 1024, 0) is None
    assert check_file("a.pdf", 50 * 1024 * 1024 + 1, 0) == "too_large"
    assert check_file("a.pdf", 1, 30) == "too_many_files"
    assert LIMITS["subjects"] == 10
    assert rejection_message("ask_limit") == "You've used today's 50 questions. Ask AURA resets at midnight."
