"""Whole-branch review fixes: real page counts, legacy Office files, written level guard, plan sync, retry and minutes parity."""
import io
import os
import shutil
import zipfile

import pytest

from backend.app import models as m
from backend.app.services.processing import extract as ex
from backend.app.services.processing.pipeline import ProcessingManager

from .conftest import docx_bytes, hdr, upload
from .test_files import MB, new_subject
from .test_learning_api import CPU, PAGING, Api, start, words


def pdf_bytes(pages: int, pad: int = 0) -> bytes:
    """A minimal valid PDF with `pages` blank pages; `pad` bytes of junk in a stream make it big without adding pages."""
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>",
            b"<< /Type /Pages /Kids [" + b" ".join(f"{3 + i} 0 R".encode() for i in range(pages)) + b"] /Count " + str(pages).encode() + b" >>"]
    objs += [b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>" for _ in range(pages)]
    if pad:
        objs.append(b"<< /Length %d >>\nstream\n" % pad + b"x" * pad + b"\nendstream")
    out, offs = bytearray(b"%PDF-1.4\n"), []
    for i, o in enumerate(objs, 1):
        offs.append(len(out))
        out += f"{i} 0 obj\n".encode() + o + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += b"".join(f"{o:010d} 00000 n \n".encode() for o in offs)
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)


def pptx_bytes(slides: int, pad: int = 0) -> bytes:
    from pptx import Presentation

    prs = Presentation()
    for _ in range(slides):
        prs.slides.add_slide(prs.slide_layouts[6])
    buf = io.BytesIO()
    prs.save(buf)
    if pad:
        with zipfile.ZipFile(buf, "a") as z:
            z.writestr("ppt/media/big.bin", os.urandom(pad), compress_type=zipfile.ZIP_STORED)
    return buf.getvalue()


@pytest.fixture
def queued(monkeypatch):
    """Uploads stay queued (counted toward the page cap) instead of being processed."""
    monkeypatch.setattr(ProcessingManager, "submit", lambda *a, **k: None)


def test_count_pages_reads_real_counts_and_falls_back_to_none():
    assert ex.count_pages("pdf", io.BytesIO(pdf_bytes(7))) == 7
    assert ex.count_pages("pptx", io.BytesIO(pptx_bytes(4))) == 4
    assert ex.count_pages("pdf", io.BytesIO(b"not a pdf")) is None
    assert ex.count_pages("pptx", io.BytesIO(b"not a zip")) is None
    assert ex.count_pages("txt", io.BytesIO(b"x")) is None


def test_image_heavy_files_use_the_real_page_count(client, queued):
    sid = new_subject(client)
    big = pdf_bytes(2, pad=15 * MB)  # estimated at 154 pages, really 2
    slides = pptx_bytes(3, pad=15 * MB)  # estimated at 77 slides, really 3
    r = upload(client, sid, [("a.pdf", big, "material"), ("b.pdf", big, "material"), ("c.pptx", slides, "material"),
                             ("d.pptx", slides, "material")])
    assert r.status_code == 201 and len(r.json()["accepted"]) == 4
    assert [f["pages"] for f in r.json()["accepted"]] == [2, 2, 3, 3]


def test_page_cap_messages(client, queued):
    sid = new_subject(client)
    assert upload(client, sid, [("a.pdf", pdf_bytes(200), "material")]).status_code == 201
    r = upload(client, sid, [("b.pdf", pdf_bytes(200), "material")])
    assert r.status_code == 207 and r.json()["rejected"] == [
        {"name": "b.pdf", "reason": "This file has 200 pages/slides, but this subject only has room for 100 more (limit 300)."}]
    assert upload(client, sid, [("c.pdf", pdf_bytes(100), "material")]).status_code == 201
    r = upload(client, sid, [("d.pdf", pdf_bytes(1), "material")])
    assert r.json()["rejected"][0]["reason"] == "This subject has reached 300 pages/slides."


def test_old_ppt_doc_without_soffice_fail_honestly(client, monkeypatch):
    monkeypatch.setattr(ex.shutil, "which", lambda name: None)
    sid = new_subject(client)
    r = upload(client, sid, [("old.doc", b"\xd0\xcf\x11\xe0" + b"0" * 500, "material"), ("old.ppt", b"\xd0\xcf\x11\xe0" + b"0" * 500, "material")])
    assert r.status_code == 201
    files = client.get(f"/api/subjects/{sid}/files", headers=hdr()).json()
    assert [f["stage"] for f in files] == ["failed", "failed"]
    assert {f["error"] for f in files} == {"This is an older .ppt/.doc file. Save it as .pptx/.docx and upload it again."}


@pytest.mark.skipif(shutil.which("soffice") is None, reason="LibreOffice is not installed")
def test_old_doc_is_converted_with_soffice(client, tmp_path):
    import subprocess

    (tmp_path / "a.docx").write_bytes(docx_bytes([("h", "Paging"), ("p", "Paging divides memory into fixed size pages and frames. " * 5)]))
    subprocess.run(["soffice", "--headless", "--convert-to", "doc", "--outdir", str(tmp_path), str(tmp_path / "a.docx")],
                   check=True, capture_output=True, timeout=120)
    sid = new_subject(client)
    r = upload(client, sid, [("old.doc", (tmp_path / "a.doc").read_bytes(), "material")])
    assert r.status_code == 201
    assert client.get(f"/api/subjects/{sid}/files", headers=hdr()).json()[0]["stage"] == "done"


def test_written_applies_only_at_the_session_level(client):
    api = Api(client)
    api.set_progress(PAGING, level=5, answered=10)
    w = api.post(f"/topics/{api.topics[PAGING]}/written").json()
    api.set_progress(PAGING, level=6)  # the topic moved on after the question was asked
    with api.db() as db:
        kws = db.query(m.WrittenBank).filter_by(topic_id=api.topics[PAGING], level=5).first().keywords
    res = api.post(f"/written/{w['id']}/answer", {"text": words(70, " ".join(kws))}).json()
    assert res["passed"] is True and res["progress"]["level"] == 6 and res["progress"]["answered"] == 10
    assert api.get(f"/topics/{api.topics[PAGING]}").json()["progress"]["answered"] == 10


def test_plan_steps_done_when_a_quiz_lifts_the_topic(client):
    api = Api(client)
    plan = api.post(f"/subjects/{api.sid}/plan", {"minutes": 480}).json()
    step = next(s for s in plan["steps"] if s["topicId"] == api.topics[PAGING])
    api.set_progress(PAGING, level=4, answered=5, unresolved_misconception=False, streak_correct=0, streak_wrong=0)
    s = start(api)
    while not s["finished"]:
        s = api.answer(s, True, 4).json()["session"]
    got = api.get(f"/subjects/{api.sid}/plan").json()
    assert next(x for x in got["steps"] if x["id"] == step["id"])["done"] is True
    other = [x for x in got["steps"] if x["topicId"] != api.topics[PAGING]]
    assert other and not any(x["done"] for x in other)


def test_plan_steps_stay_open_while_the_topic_is_weak(client):
    api = Api(client)
    plan = api.post(f"/subjects/{api.sid}/plan", {"minutes": 480}).json()
    s = start(api, title=CPU)
    while not s["finished"]:
        s = api.answer(s, False, 5).json()["session"]
    assert not any(x["done"] for x in api.get(f"/subjects/{api.sid}/plan").json()["steps"] if x["topicId"] == api.topics[CPU])
    assert plan["steps"]


def test_retry_only_failed_files(client):
    sid = new_subject(client)
    t = b"Threads share the address space of their process. " * 10
    fid = upload(client, sid, [("t.txt", t, "material")]).json()["accepted"][0]["id"]
    r = client.post(f"/api/files/{fid}/retry", headers=hdr())
    assert r.status_code == 409 and r.json() == {"code": "invalid", "message": "Only failed files can be retried."}


def test_fractional_plan_minutes_are_rounded(client):
    api = Api(client)
    p = api.post(f"/subjects/{api.sid}/plan", {"minutes": 90.5}).json()
    assert p["minutes"] == 91 and all(isinstance(x["minutes"], int) for x in p["steps"])
    p = api.post(f"/subjects/{api.sid}/plan", {"minutes": 100.4}).json()
    assert p["minutes"] == 100 and sum(x["minutes"] for x in p["steps"]) <= 100


def test_seed_demo_subject_defaults_off():
    from backend.app.config import Settings

    assert Settings(_env_file=None).seed_demo_subject is False
