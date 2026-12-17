"""Fix round 1: concurrency, limits, auth defaults, bounded parsing, rebuild ordering, NIM fallback."""
import io
import threading
import time
import zipfile
from types import SimpleNamespace

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from backend.app import models as m
from backend.app.config import Settings
from backend.app.main import create_app
from backend.app.services.ai.nim import NimProvider
from backend.app.services.learning import quiz as quizsvc
from backend.app.services.processing import extract as ex

from .conftest import docx_bytes, hdr, make_settings, upload
from .test_learning_api import PAGING, Api, ask, start

MB = 1024 * 1024


@pytest.fixture
def api(client):
    return Api(client)


# ---- concurrency ------------------------------------------------------------------------------

def _body(api, quiz, correct=True):
    qid = quiz["current"]["id"]
    ci, _ = api.question(qid)
    return {"questionId": qid, "optionIndex": ci if correct else (ci + 1) % 4, "confidence": 3}


def test_stale_second_submit_applies_progress_once(api):
    """Two requests that both loaded the session before either committed: the compare-and-swap lets one through."""
    quiz = start(api)
    body = _body(api, quiz)
    sessions = api.c.app.state.sessions
    provider = api.c.app.state.provider
    with sessions() as db1, sessions() as db2:
        u1, u2 = db1.get(m.User, "alice"), db2.get(m.User, "alice")
        q1, q2 = db1.get(m.QuizSession, quiz["id"]), db2.get(m.QuizSession, quiz["id"])
        _ = (q1.answers, q2.answers)  # both snapshots predate the other's commit
        r1 = quizsvc.submit_answer(db1, u1, q1, db1.get(m.Topic, q1.topic_id), body, provider)
        r2 = quizsvc.submit_answer(db2, u2, q2, db2.get(m.Topic, q2.topic_id), body, provider)
    assert r2.model_dump(by_alias=True) == r1.model_dump(by_alias=True)  # the loser replays the stored result
    with sessions() as db:
        assert db.scalar(select(func.count()).select_from(m.QuizAnswer).where(m.QuizAnswer.session_id == quiz["id"])) == 1
        assert db.get(m.QuizSession, quiz["id"]).idx == 1


def test_threaded_double_submit_one_answer_row(api):
    quiz = start(api)
    body = _body(api, quiz)
    out, barrier = [], threading.Barrier(2)

    def go():
        barrier.wait()
        out.append(api.post(f"/quizzes/{quiz['id']}/answers", body))

    ts = [threading.Thread(target=go) for _ in range(2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sorted(r.status_code for r in out) in ([200, 200], [200, 400])
    with api.db() as db:
        assert db.scalar(select(func.count()).select_from(m.QuizAnswer).where(m.QuizAnswer.session_id == quiz["id"])) == 1
        assert db.get(m.QuizSession, quiz["id"]).idx == 1


def test_second_active_session_is_blocked_by_the_index(api):
    quiz = start(api)
    with api.db() as db:
        dup = m.QuizSession(topic_id=quiz["topicId"], user_id="alice", mode="quiz", total=10, current_question_id=None)
        db.add(dup)
        with pytest.raises(Exception) as e:
            db.flush()
        assert "UNIQUE" in str(e.value).upper()


def test_parallel_starts_return_one_session(api):
    tid = api.topics[PAGING]
    out, barrier = [], threading.Barrier(2)

    def go(mode):
        barrier.wait()
        out.append((mode, api.post(f"/topics/{tid}/quizzes", {"mode": mode}).status_code))

    ts = [threading.Thread(target=go, args=("quiz",)) for _ in range(2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sorted(c for _, c in out) in ([200, 201],)
    with api.db() as db:
        n = db.scalar(select(func.count()).select_from(m.QuizSession).where(m.QuizSession.topic_id == tid, m.QuizSession.finished.is_(False)))
        assert n == 1


def test_start_race_loser_gets_409_for_other_mode(api, monkeypatch):
    """The loser of a start race with a different mode gets the R9 409."""
    tid = api.topics[PAGING]
    first = api.post(f"/topics/{tid}/quizzes", {"mode": "quiz"})
    assert first.status_code == 201
    real = quizsvc.active_session
    calls = {"n": 0}

    def blind_first_time(db, uid, tid_):  # the loser's first look finds nothing (the winner has not committed yet)
        calls["n"] += 1
        return None if calls["n"] == 1 else real(db, uid, tid_)

    monkeypatch.setattr(quizsvc, "active_session", blind_first_time)
    r = api.post(f"/topics/{tid}/quizzes", {"mode": "placement"})
    assert r.status_code == 409 and r.json()["code"] == "invalid"
    r = api.post(f"/topics/{tid}/quizzes", {"mode": "quiz"})
    assert r.status_code == 200


def test_ask_limit_under_concurrency(api):
    with api.db() as db:
        db.add(m.AskUsage(user_id="alice", day=__import__("backend.app.clock", fromlist=["x"]).today(), count=49))
        db.commit()
    out, barrier = [], threading.Barrier(2)

    def go():
        barrier.wait()
        out.append(ask(api).status_code)

    ts = [threading.Thread(target=go) for _ in range(2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sorted(out) == [200, 429]
    assert api.get("/me/usage").json()["askToday"] == 50


def test_sqlite_uses_wal_and_busy_timeout(client):
    with client.app.state.engine.connect() as c:
        assert c.exec_driver_sql("PRAGMA journal_mode").scalar() == "wal"
        assert c.exec_driver_sql("PRAGMA busy_timeout").scalar() == 30000


# ---- request limits ---------------------------------------------------------------------------

def test_oversized_content_length_is_413(client):
    sid = client.get("/api/subjects", headers=hdr()).json()[0]["id"]
    r = client.post(f"/api/subjects/{sid}/files", content=b"x", headers={**hdr(), "content-length": str(300 * MB),
                                                                       "content-type": "multipart/form-data; boundary=x"})
    assert r.status_code == 413 and r.json() == {"code": "invalid", "message": "Upload too large."}


def test_json_body_over_64kb_is_413_and_has_cors(client):
    h = {**hdr(), "Origin": "http://localhost:3000"}
    r = client.post("/api/subjects", json={"name": "x" * 70_000}, headers=h)
    assert r.status_code == 413 and r.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_chunked_json_over_limit_is_413(client):
    def gen():
        for _ in range(10):
            yield b'{"name":"' + b"x" * 10_000 if _ == 0 else b"x" * 10_000
    r = client.post("/api/subjects", content=gen(), headers={**hdr(), "content-type": "application/json"})
    assert r.status_code == 413


def test_too_many_parts_in_one_request(client):
    sid = client.post("/api/subjects", json={"name": "F"}, headers=hdr()).json()["id"]
    t = b"Deadlock needs four conditions to hold at once. " * 5
    r = upload(client, sid, [(f"f{i}.txt", t, "material") for i in range(31)])
    assert r.status_code in (400, 413, 422)
    assert client.get(f"/api/subjects/{sid}/files", headers=hdr()).json() == []


def test_question_and_written_text_caps(api):
    assert ask(api, "q" * 2001).status_code == 400
    assert ask(api, "q" * 2000).status_code == 200
    w = api.post(f"/topics/{api.topics[PAGING]}/written")
    if w.status_code == 201:
        r = api.post(f"/written/{w.json()['id']}/answer", {"text": "a" * 10_001})
        assert r.status_code == 400 and r.json()["code"] == "invalid"


def test_subject_field_validation(client):
    h = hdr()
    assert client.post("/api/subjects", json={"name": "n" * 121}, headers=h).status_code == 400
    assert client.post("/api/subjects", json={"name": "ok", "examType": "t" * 41}, headers=h).status_code == 400
    assert client.post("/api/subjects", json={"name": "ok", "examDate": "tomorrow-ish"}, headers=h).status_code == 400
    r = client.post("/api/subjects", json={"name": "ok", "examDate": "2031-05-04", "examType": "Final"}, headers=h)
    assert r.status_code == 201 and r.json()["examDate"] == "2031-05-04"
    assert client.patch(f"/api/subjects/{r.json()['id']}", json={"examDate": "nope"}, headers=h).status_code == 400


def test_hostile_upload_name_is_stored_safely(client, tmp_path):
    sid = client.post("/api/subjects", json={"name": "H"}, headers=hdr()).json()["id"]
    t = b"Paging divides memory into pages and frames for processes. " * 5
    r = upload(client, sid, [("../../x.pdf", t, "material"), ("..\\..\\evil.txt", t, "material"), ("a" * 400 + ".txt", t, "material")])
    names = [f["name"] for f in r.json()["accepted"]]
    assert names[0] == "x.pdf" and names[1] == "evil.txt" and len(names[2]) <= 300 and names[2].endswith(".txt")
    root = (tmp_path / "storage").resolve()
    stored = [p for p in root.rglob("*") if p.is_file()]
    assert stored and all(root in p.parents and len(p.name) <= 255 for p in stored)
    assert not (tmp_path / "x.pdf").exists() and not (tmp_path.parent / "x.pdf").exists()


# ---- auth -------------------------------------------------------------------------------------

def test_jwt_alg_none_and_expired_are_401(client):
    claims = {"sub": "u1", "aud": "authenticated", "exp": int(time.time()) + 600}
    none_tok = jwt.encode(claims, None, algorithm="none")
    assert client.get("/api/subjects", headers={"Authorization": f"Bearer {none_tok}"}).status_code == 401
    expired = jwt.encode({**claims, "exp": int(time.time()) - 10}, "jwt-test-secret", algorithm="HS256")
    assert client.get("/api/subjects", headers={"Authorization": f"Bearer {expired}"}).status_code == 401


def test_image_token_tampered_or_expired(client):
    from backend.app.auth import sign_image_token

    a = hdr()
    sid = client.get("/api/subjects", headers=a).json()[0]["id"]
    tid = client.get(f"/api/subjects/{sid}/topics", headers=a).json()["topics"][0]["id"]
    src_id = client.get(f"/api/topics/{tid}", headers=a).json()["sources"][0]["sourceId"]
    settings = client.app.state.settings
    good = sign_image_token(settings, src_id)
    r = client.get(f"/api/sources/{src_id}/image?t={good}")
    assert r.status_code == 200 and r.headers["x-content-type-options"] == "nosniff"
    exp, mac = good.split(".")
    assert client.get(f"/api/sources/{src_id}/image?t={exp}.{mac[:-1]}{"1" if mac[-1] == "0" else "0"}").status_code == 401  # tampered mac
    assert client.get(f"/api/sources/{src_id}/image?t={int(exp) + 99}.{mac}").status_code == 401  # tampered expiry
    old = sign_image_token(settings, src_id, now=time.time() - 7200)
    assert client.get(f"/api/sources/{src_id}/image?t={old}").status_code == 401  # expired
    other = sign_image_token(settings, "someone-else")
    assert client.get(f"/api/sources/{src_id}/image?t={other}").status_code == 401  # bound to another id


def test_demo_auth_defaults_off():
    assert Settings(_env_file=None).allow_demo_auth is False


def test_refuses_demo_auth_with_jwt_secret(tmp_path):
    with pytest.raises(ValueError, match="ALLOW_DEMO_AUTH"):
        make_settings(tmp_path, ALLOW_DEMO_AUTH_IN_PROD=False)
    assert make_settings(tmp_path, ALLOW_DEMO_AUTH_IN_PROD=True).allow_demo_auth is True
    assert make_settings(tmp_path, ALLOW_DEMO_AUTH=False, ALLOW_DEMO_AUTH_IN_PROD=False).allow_demo_auth is False


def test_signing_secret_generated_when_missing(tmp_path, caplog):
    with caplog.at_level("WARNING", logger="aura"):
        s = make_settings(tmp_path, IMAGE_SIGNING_SECRET="")
    assert len(s.image_signing_secret) == 64 and "IMAGE_SIGNING_SECRET" in caplog.text


def test_unhandled_error_keeps_cors_headers(tmp_path):
    app = create_app(make_settings(tmp_path))

    @app.get("/api/boom")
    def boom():
        raise RuntimeError("secret detail")

    with TestClient(app, raise_server_exceptions=False) as c:
        r = c.get("/api/boom", headers={"Origin": "http://localhost:3000"})
    assert r.status_code == 500 and r.json() == {"code": "server", "message": "Something went wrong. Try again."}
    assert r.headers["access-control-allow-origin"] == "http://localhost:3000"


# ---- bounded parsing --------------------------------------------------------------------------

def _zip(files: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for k, v in files.items():
            z.writestr(k, v)
    return buf.getvalue()


def test_zip_bomb_is_refused():
    bomb = _zip({"word/document.xml": b"0" * (30 * MB)})  # ~30 KB on disk, 30 MB unpacked: ratio far over 100:1
    with pytest.raises(ex.ExtractionError) as e:
        ex.extract("docx", bomb)
    assert e.value.message == "This file is too large or complex to read."
    with pytest.raises(ex.ExtractionError) as e:
        ex.extract("pptx", bomb)
    assert e.value.message == ex.TOO_COMPLEX


def test_normal_docx_passes_the_zip_check():
    ex.check_zip(docx_bytes([("h", "Heading"), ("p", "Some text here that is long enough. " * 30)]))


def test_pdf_over_300_pages_fails_before_parsing(monkeypatch):
    class FakePdf:
        pages = [object()] * 301

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    import pdfplumber

    monkeypatch.setattr(pdfplumber, "open", lambda _b: FakePdf())
    with pytest.raises(ex.ExtractionError) as e:
        ex.extract_pdf(b"%PDF")
    assert e.value.message == ex.TOO_COMPLEX


def test_time_budget_stops_extraction():
    doc = docx_bytes([("p", "A sentence about paging and frames in memory. " * 10)] * 5)
    with pytest.raises(ex.ExtractionError) as e:
        ex.extract("docx", doc, timeout_s=-1)
    assert e.value.message == ex.TOO_COMPLEX


def test_clean_keeps_non_ascii_and_strips_controls():
    out = ex._clean("Résumé 数据结构 naïve\x00\x07 text\u200b ok https://x.io/a")
    assert "Résumé" in out and "数据结构" in out and "naïve" in out
    assert "\x00" not in out and "\x07" not in out and "http" not in out


# ---- rebuild ordering and recovery ------------------------------------------------------------

TEXT = b"Paging divides memory into fixed size frames and pages. The page table maps pages to frames for each process. " * 6


def test_file_is_not_done_until_topics_exist(client, monkeypatch):
    from backend.app.services.processing import pipeline

    seen = {}
    real = pipeline.rebuild_subject

    def spy(db, subject, provider, storage):
        seen["stage"] = [f.stage for f in subject.files if f.name == "a.txt"]
        return real(db, subject, provider, storage)

    monkeypatch.setattr(pipeline, "rebuild_subject", spy)
    sid = client.post("/api/subjects", json={"name": "R"}, headers=hdr()).json()["id"]
    upload(client, sid, [("a.txt", TEXT, "material")])
    assert seen["stage"] == ["diagrams"]  # non-final while the rebuild runs
    f = client.get(f"/api/subjects/{sid}/files", headers=hdr()).json()[0]
    assert f["stage"] == "done" and client.get(f"/api/subjects/{sid}/topics", headers=hdr()).json()["topics"]


def test_failed_rebuild_marks_file_failed_and_retry_rebuilds(client, monkeypatch):
    from backend.app.services.processing import pipeline

    real = pipeline.rebuild_subject
    state = {"fail": True}

    def flaky(db, subject, provider, storage):
        if state["fail"]:
            raise RuntimeError("boom")
        return real(db, subject, provider, storage)

    monkeypatch.setattr(pipeline, "rebuild_subject", flaky)
    sid = client.post("/api/subjects", json={"name": "R"}, headers=hdr()).json()["id"]
    upload(client, sid, [("a.txt", TEXT, "material")])
    f = client.get(f"/api/subjects/{sid}/files", headers=hdr()).json()[0]
    assert f["stage"] == "failed" and f["error"] == "We read this file but couldn't build topics. Retry."
    assert client.get(f"/api/subjects/{sid}/topics", headers=hdr()).json()["topics"] == []
    state["fail"] = False
    assert client.post(f"/api/files/{f['id']}/retry", headers=hdr()).status_code == 200
    f = client.get(f"/api/subjects/{sid}/files", headers=hdr()).json()[0]
    assert f["stage"] == "done" and client.get(f"/api/subjects/{sid}/topics", headers=hdr()).json()["topics"]


def test_startup_requeues_rebuild_for_subject_without_topics(tmp_path):
    s = make_settings(tmp_path)
    with TestClient(create_app(s)) as c:
        sid = c.post("/api/subjects", json={"name": "R"}, headers=hdr()).json()["id"]
        upload(c, sid, [("a.txt", TEXT, "material")])
        with c.app.state.sessions() as db:
            db.query(m.Topic).filter_by(subject_id=sid).delete()
            db.commit()
        assert c.get(f"/api/subjects/{sid}/topics", headers=hdr()).json()["topics"] == []
    with TestClient(create_app(s)) as c:
        assert c.get(f"/api/subjects/{sid}/topics", headers=hdr()).json()["topics"]


# ---- NIM mid-stream ---------------------------------------------------------------------------

class _Stream:
    def __init__(self, pieces, then=None):
        self.pieces, self.then = pieces, then

    def __iter__(self):
        for p in self.pieces:
            yield SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content=p))])
        if self.then:
            raise self.then


def _client(stream):
    return SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=lambda **kw: stream)))


def test_nim_stream_failure_after_partial_output_is_not_spliced():
    nim = NimProvider("k", "m", "http://x", client=_client(_Stream(["Paging is ", "a scheme"], RuntimeError("drop"))))
    out = "".join(nim.answer("what is paging", "Paging is a scheme. " * 5, True))
    assert out == "Paging is a scheme\n\n(Answer interrupted. Try again.)"


def test_nim_stream_failure_before_output_falls_back():
    def boom(**kw):
        raise RuntimeError("down")

    nim = NimProvider("k", "m", "http://x", client=SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=boom))))
    assert "".join(nim.answer("what is a page table", "A page table maps pages to frames. " * 5, True))
