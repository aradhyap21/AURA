"""Quiz, placement, written, remediation, plan, ask and account deletion. Ports the intent of the frontend mock tests."""
from datetime import timedelta

import pytest

from backend.app import clock
from backend.app import models as m

from .conftest import hdr, make_settings

PAGING = "Paging & Virtual Memory"
CPU = "CPU Scheduling Algorithms"


class Api:
    def __init__(self, client, user="alice"):
        self.c, self.h, self.user = client, hdr(user), user
        self.sid = client.get("/api/subjects", headers=self.h).json()[0]["id"]
        self.topics = {t["title"]: t["id"] for t in client.get(f"/api/subjects/{self.sid}/topics", headers=self.h).json()["topics"]}

    def post(self, url, body=None):
        return self.c.post(f"/api{url}", json=body, headers=self.h)

    def get(self, url):
        return self.c.get(f"/api{url}", headers=self.h)

    def db(self):
        return self.c.app.state.sessions()

    def question(self, qid):
        with self.db() as db:
            q = db.get(m.QuestionBank, qid)
            return q.correct_index, q.text

    def set_progress(self, title, **kw):
        with self.db() as db:
            row = db.get(m.TopicProgressRow, self.topics[title])
            for k, v in kw.items():
                setattr(row, k, v)
            db.commit()

    def answer(self, quiz, correct, conf, qid=None):
        qid = qid or quiz["current"]["id"]
        ci, _ = self.question(qid)
        return self.post(f"/quizzes/{quiz['id']}/answers", {"questionId": qid, "optionIndex": ci if correct else (ci + 1) % 4, "confidence": conf})


@pytest.fixture
def api(client):
    return Api(client)


def start(api, mode="quiz", title=PAGING):
    r = api.post(f"/topics/{api.topics[title]}/quizzes", {"mode": mode})
    assert r.status_code in (200, 201), r.text
    return r.json()


# ---- quiz -------------------------------------------------------------------------------------

def test_start_statuses_and_mode_conflict(api):
    tid = api.topics[PAGING]
    r = api.post(f"/topics/{tid}/quizzes", {"mode": "quiz"})
    assert r.status_code == 201 and r.json()["total"] == 10 and r.json()["current"]["level"] == 1
    assert api.post(f"/topics/{tid}/quizzes", {"mode": "quiz"}).status_code == 200
    r = api.post(f"/topics/{tid}/quizzes", {"mode": "placement"})
    assert r.status_code == 409 and r.json() == {"code": "invalid", "message": "You have a quiz in progress for this topic. Resume it first."}
    assert api.post(f"/topics/{tid}/quizzes", {"mode": "nope"}).status_code == 400


def test_never_leaks_the_answer_key(api):
    quiz = start(api)
    assert "correctIndex" not in str(quiz) and "explanation" not in str(quiz)


def test_levels_up_after_two_confident_correct(api):
    quiz = start(api)
    r1 = api.answer(quiz, True, 4).json()
    assert r1["levelChanged"] is None and r1["correctIndex"] in range(4) and r1["explanation"]
    r2 = api.answer(r1["session"], True, 4).json()
    assert r2["levelChanged"] == "up" and r2["progress"]["level"] == 2 and r2["session"]["current"]["level"] == 2


def test_double_submit_is_idempotent(api):
    quiz = start(api)
    qid = quiz["current"]["id"]
    a = api.answer(quiz, True, 4).json()
    b = api.answer(quiz, True, 4, qid).json()
    assert a == b
    s = api.get(f"/quizzes/{quiz['id']}").json()
    assert len(s["answers"]) == 1 and s["progress"]["streakCorrect"] == 1 and s["progress"]["answered"] == 1


def test_confident_wrong_is_a_misconception(api):
    r = api.answer(start(api), False, 5).json()
    assert r["record"]["misconception"] is True and r["progress"]["unresolvedMisconception"] is True


def test_not_current_question_is_400(api):
    quiz = start(api)
    r = api.post(f"/quizzes/{quiz['id']}/answers", {"questionId": "nope", "optionIndex": 0, "confidence": 3})
    assert r.status_code == 400 and r.json()["code"] == "invalid"
    r = api.post(f"/quizzes/{quiz['id']}/answers", {"questionId": quiz["current"]["id"], "optionIndex": 9, "confidence": 3})
    assert r.status_code == 400


def test_ten_wrong_answers_finish_with_ten_answers_and_cycle(api):
    s = start(api)
    seen = []
    for _ in range(10):
        assert not s["finished"]
        seen.append(s["current"]["id"])
        s = api.answer(s, False, 1).json()["session"]
    assert s["finished"] and len(s["answers"]) == 10 and s["progress"]["level"] == 1 and s["current"] is None
    assert api.get(f"/topics/{api.topics[PAGING]}/quizzes/active").status_code == 204


def test_prefers_unseen_questions_and_replays_cycled_ones_by_position(api):
    s = start(api)
    first = s["current"]["id"]
    results = []
    for _ in range(10):
        r = api.answer(s, False, 1).json()
        results.append(r)
        s = r["session"]
    ids = [a["questionId"] for a in s["answers"]]
    assert len(set(ids[:3])) == 3  # unseen questions come before any repeat
    # a question answered earlier and not current replays its stored result
    replay = api.post(f"/quizzes/{s['id']}/answers", {"questionId": first, "optionIndex": 0, "confidence": 5})
    assert replay.status_code == 200 and replay.json()["record"]["questionId"] == first
    assert len(api.get(f"/quizzes/{s['id']}").json()["answers"]) == 10


def test_finishes_early_at_level_5_with_written_available(api):
    s = start(api)
    n = 0
    while not s["finished"]:
        s = api.answer(s, True, 4).json()["session"]
        n += 1
    assert n <= 10 and s["progress"]["level"] == 5
    assert s["summary"]["endLevel"] == 5 and s["summary"]["writtenAvailable"] is True and s["summary"]["startLevel"] == 1


def test_placement_level_3_with_misconception(api):
    s = start(api, "placement")
    assert s["total"] == 4
    before = s["progress"]
    for i, (ok, conf) in enumerate([(True, 4), (True, 3), (False, 4), (True, 5)]):
        assert s["current"]["level"] == i + 1
        s = api.answer(s, ok, conf).json()["session"]
        if i < 3:
            assert s["progress"] == before  # untouched until the end
    assert s["finished"] and s["progress"]["level"] == 3 and s["progress"]["unresolvedMisconception"] is True
    assert s["progress"]["answered"] == 4
    assert s["summary"] == {"startLevel": 1, "endLevel": 3, "misconceptions": 1, "writtenAvailable": False}


def test_resume_after_reload(api, client):
    quiz = start(api)
    r = api.answer(quiz, True, 3).json()
    fresh = Api(client)  # a "reload": new client object, same token
    active = fresh.get(f"/topics/{fresh.topics[PAGING]}/quizzes/active").json()
    assert active["id"] == quiz["id"] and active["current"]["id"] == r["session"]["current"]["id"]
    assert fresh.get(f"/topics/{fresh.topics[CPU]}/quizzes/active").status_code == 204


def test_tops_up_the_pool_when_fewer_than_3_unseen_remain(api):
    tid = api.topics[PAGING]
    calls = []
    prov = api.c.app.state.provider
    orig = prov.generate_mcqs
    prov.generate_mcqs = lambda *a, **k: (calls.append(a[1]), orig(*a, **k))[1]
    s = start(api)
    assert calls == []  # 3 unseen at the start
    api.answer(s, False, 1)  # 2 unseen left at level 1
    assert calls == [1]
    with api.db() as db:
        assert db.query(m.QuestionBank).filter_by(topic_id=tid, level=1).count() > 3


# ---- written ----------------------------------------------------------------------------------

def words(n, extra=""):
    return (extra + " " + " ".join(f"word{i}" for i in range(n))).strip()


def test_written_gated_below_level_5(api):
    api.set_progress(PAGING, level=2)
    r = api.post(f"/topics/{api.topics[PAGING]}/written")
    assert r.status_code == 409 and r.json()["code"] == "invalid"


def test_written_pass_idempotent_and_reload(api):
    api.set_progress(PAGING, level=5, answered=10)
    r = api.post(f"/topics/{api.topics[PAGING]}/written")
    assert r.status_code == 201
    w = r.json()
    assert w["level"] == 5 and set(w) == {"id", "topicId", "level", "prompt", "hint", "result"} and w["result"] is None
    assert api.get(f"/written/{w['id']}").json() == w
    with api.db() as db:
        kws = db.query(m.WrittenBank).filter_by(topic_id=api.topics[PAGING], level=5).first().keywords
    res = api.post(f"/written/{w['id']}/answer", {"text": words(70, " ".join(kws))}).json()
    assert res["passed"] is True and res["score"] == 1 and res["progress"]["level"] == 6 and res["progress"]["answered"] == 11
    assert api.post(f"/written/{w['id']}/answer", {"text": "x"}).json() == res
    assert api.get(f"/written/{w['id']}").json() == {**w, "result": res}  # reload after marking shows the result
    assert api.get(f"/topics/{api.topics[PAGING]}/quizzes/active").status_code == 204


def test_written_short_answer_scores_zero(api):
    api.set_progress(PAGING, level=5)
    w = api.post(f"/topics/{api.topics[PAGING]}/written").json()
    res = api.post(f"/written/{w['id']}/answer", {"text": words(10)}).json()
    assert res["score"] == 0 and res["passed"] is False and res["progress"]["level"] == 5
    assert res["feedback"] == "Write a few more lines. Aim for 4\u20136 in exam style."


def test_written_lists_missed_keywords(api):
    api.set_progress(PAGING, level=5)
    w = api.post(f"/topics/{api.topics[PAGING]}/written").json()
    res = api.post(f"/written/{w['id']}/answer", {"text": words(20)}).json()
    assert res["score"] == 0 and res["feedback"].startswith("You missed: ")


# ---- remediation ------------------------------------------------------------------------------

def test_remediation_uses_latest_misconception_text(api):
    quiz = start(api)
    _, text = api.question(quiz["current"]["id"])
    api.answer(quiz, False, 5)
    r = api.get(f"/topics/{api.topics[PAGING]}/remediation").json()
    assert r["misconception"] == text and r["requizLevel"] == 1 and r["steps"]
    assert set(r) == {"topicId", "severity", "explanation", "misconception", "steps", "requizLevel"}


def test_remediation_seed_and_generated(api):
    r = api.get(f"/topics/{api.topics[CPU]}/remediation").json()
    assert r["severity"] and r["misconception"] and r["requizLevel"] == 2
    with api.db() as db:  # a processed topic has no stored remediation: template from the pipeline thresholds
        db.get(m.Topic, api.topics[PAGING]).remediation_json = None
        db.commit()
    g = api.get(f"/topics/{api.topics[PAGING]}/remediation").json()
    assert g["severity"] == "critical" and len(g["steps"]) == 6 and g["misconception"] is None
    api.set_progress(PAGING, level=5)
    assert api.get(f"/topics/{api.topics[PAGING]}/remediation").json()["severity"] == "moderate"


# ---- plan -------------------------------------------------------------------------------------

def test_plan_order_persistence_and_replace(api):
    assert api.get(f"/subjects/{api.sid}/plan").status_code == 204
    r = api.post(f"/subjects/{api.sid}/plan", {"minutes": 120})
    assert r.status_code == 201
    p = r.json()
    assert "CPU Scheduling" in p["steps"][0]["title"] and p["steps"][0]["label"] == "fix misconception"
    assert sum(x["minutes"] for x in p["steps"]) <= 120
    order = [x["id"] for x in p["steps"]]
    u = api.c.patch(f"/api/plans/{p['id']}", json={"steps": [{"id": order[0], "done": True}], "order": order[::-1]}, headers=api.h)
    assert u.status_code == 200 and u.json()["steps"][-1]["done"] is True
    got = api.get(f"/subjects/{api.sid}/plan").json()
    assert [x["id"] for x in got["steps"]] == order[::-1]
    p2 = api.post(f"/subjects/{api.sid}/plan", {"minutes": 60}).json()
    assert p2["id"] != p["id"] and api.get(f"/subjects/{api.sid}/plan").json()["id"] == p2["id"]
    assert api.c.patch(f"/api/plans/{p['id']}", json={"steps": [], "order": []}, headers=api.h).status_code == 404
    assert api.post(f"/subjects/{api.sid}/plan", {"minutes": "x"}).status_code == 400


def test_plan_patch_400_cases(api):
    p = api.post(f"/subjects/{api.sid}/plan", {"minutes": 120}).json()
    order = [x["id"] for x in p["steps"]]
    patch = lambda body: api.c.patch(f"/api/plans/{p['id']}", json=body, headers=api.h).status_code  # noqa: E731
    assert patch({"steps": [], "order": order[1:]}) == 400
    assert patch({"steps": [], "order": [order[0], order[0], *order[2:]]}) == 400
    assert patch({"steps": [{"id": "nope", "done": True}], "order": order}) == 400
    assert patch({"steps": [{"id": order[0], "done": "yes"}], "order": order}) == 400
    assert patch({"steps": [{"id": order[0], "done": True}, {"id": order[0], "done": False}], "order": order}) == 400
    assert patch({"steps": []}) == 400
    assert patch({"steps": [], "order": order}) == 200


# ---- ask --------------------------------------------------------------------------------------

def ask(api, q="What is a page table?", strict=True, title=PAGING):
    return api.post(f"/topics/{api.topics[title]}/ask", {"question": q, "strict": strict})


def test_ask_streams_text_and_counts(api):
    r = ask(api)
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/plain")
    assert r.headers["x-aura-source"] == "document" and len(r.text) > 20
    assert api.get("/me/usage").json()["askToday"] == 1
    assert ask(api, "").status_code == 400


def test_ask_general_only_when_not_strict_and_off_topic(api):
    assert ask(api, "Who won the 1998 world cup?", False).headers["x-aura-source"] == "general"
    assert ask(api, "Who won the 1998 world cup?", True).headers["x-aura-source"] == "document"
    assert ask(api, "Explain paging please", False).headers["x-aura-source"] == "document"


def test_ask_limit_50_then_resets_next_utc_day(api, monkeypatch):
    for _ in range(50):
        assert ask(api).status_code == 200
    r = ask(api)
    assert r.status_code == 429
    assert r.json() == {"code": "limit_reached", "message": "You've used today's 50 questions. Ask AURA resets at midnight.", "detail": "ask_limit"}
    assert api.get("/me/usage").json()["askToday"] == 50
    tomorrow = clock.today() + timedelta(days=1)
    monkeypatch.setattr(clock, "today", lambda: tomorrow)
    assert ask(api).status_code == 200
    assert api.get("/me/usage").json()["askToday"] == 1


# ---- isolation and account ---------------------------------------------------------------------

def test_learning_ids_are_404_for_other_users(api, client):
    quiz = start(api)
    api.set_progress(PAGING, level=5)
    w = api.post(f"/topics/{api.topics[PAGING]}/written").json()
    plan = api.post(f"/subjects/{api.sid}/plan", {"minutes": 60}).json()
    bob = hdr("bob")
    tid = api.topics[PAGING]
    calls = [
        ("post", f"/topics/{tid}/quizzes", {"mode": "quiz"}), ("get", f"/topics/{tid}/quizzes/active", None),
        ("get", f"/quizzes/{quiz['id']}", None),
        ("post", f"/quizzes/{quiz['id']}/answers", {"questionId": quiz["current"]["id"], "optionIndex": 0, "confidence": 3}),
        ("post", f"/topics/{tid}/written", None), ("get", f"/written/{w['id']}", None),
        ("post", f"/written/{w['id']}/answer", {"text": "x"}), ("get", f"/topics/{tid}/remediation", None),
        ("get", f"/subjects/{api.sid}/plan", None), ("post", f"/subjects/{api.sid}/plan", {"minutes": 60}),
        ("patch", f"/plans/{plan['id']}", {"steps": [], "order": []}), ("post", f"/topics/{tid}/ask", {"question": "page", "strict": True}),
    ]
    for method, url, body in calls:
        r = client.request(method.upper(), f"/api{url}", json=body, headers=bob)
        assert r.status_code == 404 and r.json()["code"] == "not_found", (method, url, r.status_code)
    assert api.get(f"/quizzes/{quiz['id']}").status_code == 200  # alice untouched


def test_delete_account_reseeds(api, client, tmp_path):
    api.post("/subjects", {"name": "Extra"})
    assert len(api.get("/subjects").json()) == 2
    start(api)
    ask(api)
    r = client.delete("/api/me", headers=api.h)
    assert r.status_code == 204 and r.content == b""
    subs = api.get("/subjects").json()
    assert len(subs) == 1 and subs[0]["id"] != api.sid
    assert api.get("/me/usage").json()["askToday"] == 0
    with api.db() as db:
        assert db.query(m.QuizSession).count() == 0 and db.query(m.Subject).count() == 1


def test_delete_account_removes_stored_files(api, client):
    from .conftest import upload

    r = upload(client, api.sid, [("a.txt", b"Paging is a memory management scheme that avoids external fragmentation of memory.", "material")])
    assert r.status_code in (201, 207)
    storage_dir = client.app.state.settings.storage_path
    assert any(storage_dir.rglob("*.txt"))
    assert client.delete("/api/me", headers=api.h).status_code == 204
    assert not any(storage_dir.rglob("*.txt"))
