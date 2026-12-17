"""Follow-ups from the overnight build log: bounded PDF page count at upload, one shared time budget
for legacy conversion + extraction, and no stray LibreOffice processes on timeout."""

from __future__ import annotations

import io
import os
import stat
import sys
import time

import pytest

from backend.app.services.processing import extract as ex


def _pdf_with_count(n: int) -> bytes:
    kids = " ".join(f"{3 + i} 0 R" for i in range(n))
    objs = [b"%PDF-1.4\n", b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
            f"2 0 obj << /Type /Pages /Kids [{kids}] /Count {n} >> endobj\n".encode()]
    objs += [f"{3 + i} 0 obj << /Type /Page /Parent 2 0 R >> endobj\n".encode() for i in range(n)]
    return b"".join(objs) + b"%%EOF\n"


def test_count_pages_reads_declared_count_without_parsing(monkeypatch):
    import pdfplumber

    def boom(*a, **k):  # the upload path must never walk the page tree
        raise AssertionError("pdfplumber.open must not be called at upload")

    monkeypatch.setattr(pdfplumber, "open", boom)
    assert ex.count_pages("pdf", io.BytesIO(_pdf_with_count(7))) == 7


def test_count_pages_takes_the_root_count_when_trees_are_nested():
    data = _pdf_with_count(4).replace(b"%%EOF", b"9 0 obj << /Count 2 /Type /Pages /Parent 2 0 R >> endobj\n%%EOF")
    assert ex.count_pages("pdf", io.BytesIO(data)) == 4


def test_count_pages_returns_none_quickly_when_no_count_is_readable():
    junk = b"%PDF-1.7\n" + os.urandom(8 * 1024 * 1024) + b"\n%%EOF"
    t = time.monotonic()
    assert ex.count_pages("pdf", io.BytesIO(junk)) is None
    assert time.monotonic() - t < 2.0


def test_count_pages_ignores_absurd_counts():
    data = _pdf_with_count(1).replace(b"/Count 1", b"/Count 99999999")
    assert ex.count_pages("pdf", io.BytesIO(data)) is None


def test_extract_honours_a_shared_budget():
    spent = ex.Budget(0)
    time.sleep(0.01)
    with pytest.raises(ex.ExtractionError) as e:
        ex.extract("txt", b"plenty of words here to pass the readable text check easily", budget=spent)
    assert e.value.message == ex.TOO_COMPLEX


@pytest.mark.skipif(sys.platform == "win32", reason="POSIX process groups")
def test_convert_legacy_kills_the_whole_process_group_on_timeout(tmp_path, monkeypatch):
    pidfile = tmp_path / "child.pid"
    fake = tmp_path / "soffice"
    # Like soffice: the wrapper starts a long-lived child (soffice.bin) and waits on it.
    fake.write_text(f"#!/bin/sh\nsleep 30 &\necho $! > {pidfile}\nwait\n")
    fake.chmod(fake.stat().st_mode | stat.S_IEXEC)
    monkeypatch.setattr(ex.shutil, "which", lambda name: str(fake))

    budget = ex.Budget(1.0)
    t = time.monotonic()
    with pytest.raises(ex.ExtractionError) as e:
        ex.convert_legacy("ppt", b"old binary", budget)
    assert e.value.message == ex.TOO_COMPLEX
    assert time.monotonic() - t < 5.0

    child = int(pidfile.read_text().strip())
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        try:
            os.kill(child, 0)
        except ProcessLookupError:
            break
        time.sleep(0.05)
    else:
        pytest.fail("the soffice child process survived the timeout")


def test_convert_legacy_uses_what_is_left_of_the_budget(tmp_path, monkeypatch):
    fake = tmp_path / "soffice"
    fake.write_text("#!/bin/sh\nsleep 30\n")
    fake.chmod(fake.stat().st_mode | stat.S_IEXEC)
    monkeypatch.setattr(ex.shutil, "which", lambda name: str(fake))
    spent = ex.Budget(0)
    t = time.monotonic()
    with pytest.raises(ex.ExtractionError):
        ex.convert_legacy("doc", b"old", spent)
    assert time.monotonic() - t < 3.0
