import time
from types import SimpleNamespace

from fastapi.testclient import TestClient

from backend.app.main import create_app
from backend.app.services.ai.heuristic import HeuristicProvider
from backend.app.services.ai.nim import NimProvider, parse_json_object

from .conftest import docx_bytes, hdr, make_settings, upload

TEXT = ("CPU scheduling is the method by which the operating system decides which process runs next. A scheduler selects a "
        "process from the ready queue. Round Robin gives each process a fixed time quantum before preemption. First Come First "
        "Served runs processes in arrival order and suffers from the convoy effect. Preemption means the scheduler can interrupt "
        "a running process. Turnaround time is the total time from submission to completion of a process.")


def test_heuristic_levels_and_marking():
    p = HeuristicProvider()
    for level in (1, 2, 3, 4):
        qs = p.generate_mcqs(TEXT, level, 6, "CPU Scheduling")
        assert len(qs) >= 3
        for q in qs:
            assert len(q.options) == 4 and len(set(q.options)) == 4 and 0 <= q.correct_index < 4 and q.explanation and q.evidence
    w = p.generate_written(TEXT, 5, "CPU Scheduling")
    assert w.prompt and w.keywords and w.reference
    assert p.mark_written(w.prompt, "too short", w.reference)[0] == 0.0
    long = w.reference + " " + " ".join(w.keywords)
    assert p.mark_written(w.prompt, long, w.reference)[0] >= 0.7
    out = "".join(p.answer("what is round robin", TEXT, True))
    assert "Round Robin" in out


class FakeClient:
    def __init__(self, replies):
        self.replies, self.calls = list(replies), 0
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))

    def create(self, **kw):
        self.calls += 1
        r = self.replies.pop(0)
        if isinstance(r, Exception):
            raise r
        msg = SimpleNamespace(content=r)
        return SimpleNamespace(choices=[SimpleNamespace(message=msg)])


def test_nim_parses_fenced_json_and_retries():
    good = '```json\n{"questions":[{"text":"Q?","options":["a","b","c","d"],"correct_index":2,"explanation":"e"}]}\n```'
    c = FakeClient(["not json at all", good])
    nim = NimProvider("k", "m", "http://x", client=c)
    qs = nim.generate_mcqs(TEXT, 1, 3, "T")
    assert c.calls == 2 and qs[0].correct_index == 2 and qs[0].options == ["a", "b", "c", "d"]


def test_nim_falls_back_to_heuristic_without_network():
    c = FakeClient([RuntimeError("down")] * 6)
    nim = NimProvider("k", "m", "http://x", client=c)
    assert len(nim.generate_mcqs(TEXT, 1, 3, "T")) >= 1
    assert nim.generate_notes(TEXT, "T").notes
    assert nim.generate_written(TEXT, 6, "T").prompt
    assert list(nim.answer("round robin", TEXT, True))


def test_parse_json_object():
    assert parse_json_object('blah {"a": 1} tail') == {"a": 1}


def test_threaded_workers_process_files(tmp_path):
    with TestClient(create_app(make_settings(tmp_path, WORKERS=2))) as c:
        sid = c.post("/api/subjects", json={"name": "T"}, headers=hdr()).json()["id"]
        doc = docx_bytes([("h", "Scheduling"), ("p", TEXT), ("p", TEXT.replace("Round Robin", "Priority"))])
        upload(c, sid, [("a.docx", doc, "material")])
        for _ in range(100):
            files = c.get(f"/api/subjects/{sid}/files", headers=hdr()).json()
            if all(f["stage"] in ("done", "failed") for f in files):
                break
            time.sleep(0.1)
        assert files[0]["stage"] == "done"
        for _ in range(100):  # topics are built right after the file is marked done
            topics = c.get(f"/api/subjects/{sid}/topics", headers=hdr()).json()["topics"]
            if topics:
                break
            time.sleep(0.1)
        assert topics


def test_unfinished_files_are_requeued_on_startup(tmp_path):
    s = make_settings(tmp_path)
    with TestClient(create_app(s)) as c:
        sid = c.post("/api/subjects", json={"name": "T"}, headers=hdr()).json()["id"]
        upload(c, sid, [("a.txt", TEXT.encode() * 2, "material")])
        from backend.app import models as m

        with c.app.state.sessions() as db:
            f = db.query(m.SubjectFile).filter_by(name="a.txt").one()
            f.stage, f.detail, f.chunks_json = "extracting", "Extracting text", None
            db.commit()
    with TestClient(create_app(s)) as c:  # restart: the lifespan re-queues
        files = c.get(f"/api/subjects/{sid}/files", headers=hdr()).json()
        assert files[0]["stage"] == "done"
