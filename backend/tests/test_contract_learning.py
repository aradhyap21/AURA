"""Response key sets for the learning endpoints must equal the interfaces in web/src/lib/api/types.ts (parsed at test time)."""
import re
from pathlib import Path

import pytest

from backend.app import models as m

from .conftest import hdr

LIB = Path(__file__).resolve().parents[2] / "web" / "src" / "lib"
TYPES = LIB / "api" / "types.ts"


def ts_keys(name: str) -> set[str]:
    src = TYPES.read_text(encoding="utf-8") + (LIB / "learning" / "rules.ts").read_text(encoding="utf-8")
    hit = re.search(rf"export interface {name}\b[^{{]*\{{", src)
    assert hit, name
    i, depth, keys, buf = hit.end(), 1, set(), ""
    while depth:
        ch = src[i]
        if ch in "{[(<":
            depth += 1
        elif ch in "}])>":
            depth -= 1
        if depth == 1 and ch in ";\n" or depth == 0:
            mk = re.match(r"\s*(\w+)\??\s*:", buf)
            if mk:
                keys.add(mk.group(1))
            buf = ""
        else:
            buf += ch
        i += 1
    return keys


pytestmark = pytest.mark.skipif(not TYPES.exists(), reason="web/src/lib/api/types.ts not present")


def test_parser_sanity():
    assert ts_keys("TopicProgress") == {"level", "streakCorrect", "streakWrong", "unresolvedMisconception", "answered", "complete"}


def test_learning_responses_match_types_ts(client):
    h = hdr()
    sid = client.get("/api/subjects", headers=h).json()[0]["id"]
    topics = {t["title"]: t["id"] for t in client.get(f"/api/subjects/{sid}/topics", headers=h).json()["topics"]}
    tid = topics["Paging & Virtual Memory"]
    quiz = client.post(f"/api/topics/{tid}/quizzes", json={"mode": "quiz"}, headers=h).json()
    assert set(quiz) == ts_keys("QuizSession")
    assert set(quiz["current"]) == ts_keys("QuizQuestion") and set(quiz["progress"]) == ts_keys("TopicProgress")
    with client.app.state.sessions() as db:
        ci = db.get(m.QuestionBank, quiz["current"]["id"]).correct_index
    res = client.post(f"/api/quizzes/{quiz['id']}/answers", headers=h,
                      json={"questionId": quiz["current"]["id"], "optionIndex": ci, "confidence": 4}).json()
    assert set(res) == ts_keys("AnswerResult") and set(res["record"]) == ts_keys("AnswerRecord")
    assert set(res["session"]) == ts_keys("QuizSession")
    if res["source"]:
        assert set(res["source"]) == ts_keys("SourceRef")
    s = res["session"]
    while not s["finished"]:
        cid = s["current"]["id"]
        with client.app.state.sessions() as db:
            ci = db.get(m.QuestionBank, cid).correct_index
        s = client.post(f"/api/quizzes/{quiz['id']}/answers", headers=h, json={"questionId": cid, "optionIndex": ci, "confidence": 4}).json()["session"]
    assert set(s["summary"]) == {"startLevel", "endLevel", "misconceptions", "writtenAvailable"}
    plan = client.post(f"/api/subjects/{sid}/plan", json={"minutes": 120}, headers=h).json()
    assert set(plan) == ts_keys("Plan") and set(plan["steps"][0]) == ts_keys("PlanStep")
    w = client.post(f"/api/topics/{tid}/written", headers=h).json()
    assert set(w) == ts_keys("WrittenQuestion") and w["result"] is None
    wr = client.post(f"/api/written/{w['id']}/answer", json={"text": "short"}, headers=h).json()
    assert set(wr) == ts_keys("WrittenResult") and set(wr["progress"]) == ts_keys("TopicProgress")
    again = client.get(f"/api/written/{w['id']}", headers=h).json()
    assert set(again) == ts_keys("WrittenQuestion") and again["result"] == wr
    rem = client.get(f"/api/topics/{tid}/remediation", headers=h).json()
    assert set(rem) == ts_keys("Remediation") and set(rem["steps"][0]) == {"id", "title", "description"}
    assert set(client.get("/api/me/usage", headers=h).json()) == ts_keys("Usage")
