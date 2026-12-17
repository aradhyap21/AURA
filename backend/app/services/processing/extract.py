"""Turn an uploaded file into text chunks with locators.

A chunk is {"locator": "page 3", "short": "p3", "page": 3|None, "text": "..."}; lines starting with "# " are headings.
"""
from __future__ import annotations

import io
import math
import os
import re
import shutil
import subprocess
import tempfile
import time
import zipfile

KB = 1024
GENERIC_ERROR = "We couldn't open this file. It may be damaged or password-protected."
TOO_COMPLEX = "This file is too large or complex to read."
MAX_PDF_PAGES = 300  # the per-subject page cap
MAX_OCR_PAGES = 100
MAX_UNZIPPED_BYTES = 200 * KB * KB
MAX_ZIP_RATIO = 100
DEFAULT_TIMEOUT_S = 300.0
SCAN_ERROR = "We couldn't read this scan. The pages may be too blurry, or text reading (OCR) is not available."


class ExtractionError(Exception):
    def __init__(self, message: str = GENERIC_ERROR):
        super().__init__(message)
        self.message = message


class Budget:
    """A per-file time budget, checked between pages and slides. One budget covers every step for a file
    (legacy conversion and extraction share it), so a file never gets more than its allowance in total."""

    def __init__(self, seconds: float = DEFAULT_TIMEOUT_S):
        self.deadline = time.monotonic() + seconds

    def remaining(self) -> float:
        return max(0.0, self.deadline - time.monotonic())

    def check(self) -> None:
        if time.monotonic() > self.deadline:
            raise ExtractionError(TOO_COMPLEX)


def check_zip(data: bytes) -> None:
    """docx and pptx are zips: refuse zip bombs (huge total size or an extreme compression ratio) before parsing."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            total = sum(i.file_size for i in z.infolist())
    except zipfile.BadZipFile as e:
        raise ExtractionError() from e
    if total > MAX_UNZIPPED_BYTES or total > MAX_ZIP_RATIO * max(1, len(data)):
        raise ExtractionError(TOO_COMPLEX)


def kind_of(name: str) -> str:
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    return {"pdf": "pdf", "ppt": "pptx", "pptx": "pptx", "doc": "docx", "docx": "docx", "txt": "txt"}.get(ext, "image")


def estimate_pages(kind: str, size_bytes: int) -> int:
    """Ruling R7: pdf ceil(KB/100), pptx ceil(KB/200), docx/txt ceil(KB/50), image 1; minimum 1."""
    if kind == "image":
        return 1
    per = {"pdf": 100, "pptx": 200}.get(kind, 50)
    return max(1, math.ceil(size_bytes / KB / per))


# A page-tree node declares its page count: "<< /Type /Pages ... /Count N >>" (keys in either order).
_PAGES_COUNT = re.compile(
    rb"/Type\s*/Pages\b[^>]{0,2000}?/Count\s+(\d{1,7})|/Count\s+(\d{1,7})[^>]{0,2000}?/Type\s*/Pages\b"
)
_MAX_SANE_PAGES = 100_000


def _declared_pdf_pages(data: bytes) -> int | None:
    """The root page tree's declared /Count, found with one bounded linear scan (no parsing, no tree walk).
    The root holds the largest count. None when the count lives in a compressed object stream or looks absurd;
    the caller then falls back to the size estimate, and the worker enforces the real cap during extraction."""
    best = 0
    for m in _PAGES_COUNT.finditer(data):
        best = max(best, int(m.group(1) or m.group(2)))
    return best if 0 < best <= _MAX_SANE_PAGES else None


def count_pages(kind: str, fh) -> int | None:
    """The real page or slide count of an uploaded file, read cheaply and boundedly at upload time
    (no text extraction, no page-tree walk). None when it can't be counted."""
    if kind not in ("pdf", "pptx"):
        return None
    try:
        fh.seek(0)
        if kind == "pdf":
            n = _declared_pdf_pages(fh.read()) or 0
        else:
            with zipfile.ZipFile(fh) as z:
                n = sum(1 for name in z.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", name))
        return n if n > 0 else None
    except Exception:  # noqa: BLE001  a damaged file is reported later, by the worker
        return None
    finally:
        try:
            fh.seek(0)
        except Exception:  # noqa: BLE001
            pass


LEGACY_ERROR = "This is an older .ppt/.doc file. Save it as .pptx/.docx and upload it again."
LEGACY_TARGET = {"ppt": "pptx", "doc": "docx"}


def legacy_ext(name: str) -> str | None:
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    return ext if ext in LEGACY_TARGET else None


def _kill_tree(proc: subprocess.Popen) -> None:
    """soffice is a wrapper that starts soffice.bin; killing only the wrapper would orphan it, so kill the group."""
    try:
        if os.name == "posix":
            import signal

            os.killpg(proc.pid, signal.SIGKILL)
        else:
            proc.kill()
    except (ProcessLookupError, PermissionError, OSError):
        pass
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        pass


def convert_legacy(ext: str, data: bytes, budget: Budget | None = None) -> bytes:
    """Converts an old .ppt/.doc to .pptx/.docx with LibreOffice when `soffice` is on PATH. It spends from the
    file's shared time budget (extraction gets only what is left) and leaves no LibreOffice process behind."""
    soffice = shutil.which("soffice")
    if not soffice:
        raise ExtractionError(LEGACY_ERROR)
    budget = budget or Budget()
    budget.check()
    target = LEGACY_TARGET[ext]
    with tempfile.TemporaryDirectory(prefix="aura-convert-") as tmp:
        src = os.path.join(tmp, f"in.{ext}")
        with open(src, "wb") as fh:
            fh.write(data)
        proc = subprocess.Popen(
            [soffice, "--headless", "--norestore", f"-env:UserInstallation=file://{tmp}/profile",
             "--convert-to", target, "--outdir", tmp, src],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=(os.name == "posix"),  # own process group, so the timeout can kill soffice.bin too
        )
        try:
            code = proc.wait(timeout=max(0.1, budget.remaining()))
        except subprocess.TimeoutExpired as e:
            _kill_tree(proc)
            raise ExtractionError(TOO_COMPLEX) from e
        finally:
            if proc.poll() is None:
                _kill_tree(proc)
        try:
            if code != 0:
                raise RuntimeError(f"soffice exited with {code}")
            with open(os.path.join(tmp, f"in.{target}"), "rb") as fh:
                return fh.read()
        except Exception as e:  # noqa: BLE001
            raise ExtractionError(LEGACY_ERROR) from e


_HEADING_NUM = re.compile(r"^\d+(\.\d+)*[.)]?\s+\S")


def looks_like_heading(line: str, nxt: str | None) -> bool:
    s = line.strip()
    if not s or len(s) > 70 or len(s.split()) > 9 or s.endswith((".", ",", ";", "?")):
        return False
    if sum(c.isalpha() for c in s) < 3:
        return False
    if s.isupper() and len(s) > 3:
        return True
    words = s.split()
    caps = sum(w[0].isupper() for w in words if w[0].isalpha())
    titleish = caps >= max(1, len(words) - 1) or _HEADING_NUM.match(s) is not None
    return titleish and (nxt is None or len(nxt.split()) >= 6 or nxt.strip().startswith("#"))


def _mark_headings(text: str) -> str:
    lines = text.split("\n")
    out = []
    for i, ln in enumerate(lines):
        nxt = next((x for x in lines[i + 1:i + 3] if x.strip()), None)
        out.append(f"# {ln.strip()}" if (not ln.startswith("#") and looks_like_heading(ln, nxt)) else ln)
    return "\n".join(out)


def _clean(text: str) -> str:
    """Drops URLs and control characters; keeps accented and non-Latin text."""
    text = re.sub(r"https?://\S+", "", text)
    text = re.sub(r"[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u2028\u2029\ufeff]", " ", text)
    text = re.sub(r"[^\S\n]+", " ", text)  # runs of spaces, tabs and unusual spaces
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def _chunk(locator: str, short: str, text: str, page: int | None = None) -> dict:
    return {"locator": locator, "short": short, "page": page, "text": text}


def extract_pdf(data: bytes, budget: Budget | None = None) -> tuple[list[dict], int]:
    import pdfplumber

    budget = budget or Budget()
    chunks, pages = [], 0
    try:
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            pages = len(pdf.pages)  # read first: a huge file is refused before any page is parsed
            if pages > MAX_PDF_PAGES:
                raise ExtractionError(TOO_COMPLEX)
            for i, page in enumerate(pdf.pages, 1):
                budget.check()
                t = _clean(page.extract_text() or "")
                if t:
                    chunks.append(_chunk(f"page {i}", f"p{i}", _mark_headings(t), i))
    except ExtractionError:
        raise
    except Exception as e:  # noqa: BLE001
        raise ExtractionError() from e
    if sum(len(c["text"].split()) for c in chunks[:3]) < 50 and sum(len(c["text"].split()) for c in chunks) < 50:
        if pages > MAX_OCR_PAGES:
            raise ExtractionError(TOO_COMPLEX)
        budget.check()
        return _ocr_pdf(data, pages), pages  # scanned
    return chunks, pages


def _ocr_pdf(data: bytes, pages: int) -> list[dict]:
    try:
        from aura_core.extraction import extract_pdf_ocr

        text = extract_pdf_ocr(data)
    except Exception as e:  # noqa: BLE001
        raise ExtractionError(SCAN_ERROR) from e
    blocks = [b for b in text.split("\n\n") if b.strip()]
    if not blocks:
        raise ExtractionError(SCAN_ERROR)
    return [_chunk(f"page {i}", f"p{i}", _mark_headings(b), i) for i, b in enumerate(blocks, 1)]


def extract_pptx(data: bytes, budget: Budget | None = None) -> tuple[list[dict], int]:
    from pptx import Presentation

    budget = budget or Budget()
    try:
        check_zip(data)
        prs = Presentation(io.BytesIO(data))
        chunks = []
        for i, slide in enumerate(prs.slides, 1):
            budget.check()
            lines = []
            title = slide.shapes.title.text.strip() if slide.shapes.title is not None and slide.shapes.title.text else ""
            if title:
                lines.append(f"# {title}")
            for shape in slide.shapes:
                if not shape.has_text_frame or (slide.shapes.title is not None and shape == slide.shapes.title):
                    continue
                for para in shape.text_frame.paragraphs:
                    t = para.text.strip()
                    if len(t) > 3:
                        lines.append(t if t.endswith((".", "!", "?")) else t + ".")
            if slide.has_notes_slide:
                n = slide.notes_slide.notes_text_frame.text.strip()
                if n:
                    lines.append(n)
            text = _clean("\n".join(lines))
            if text:
                chunks.append(_chunk(f"slide {i}", f"s{i}", text, i))
        return chunks, len(prs.slides)
    except ExtractionError:
        raise
    except Exception as e:  # noqa: BLE001
        raise ExtractionError() from e


def extract_docx(data: bytes, budget: Budget | None = None) -> tuple[list[dict], int]:
    from docx import Document

    budget = budget or Budget()
    try:
        check_zip(data)
        doc = Document(io.BytesIO(data))
    except ExtractionError:
        raise
    except Exception as e:  # noqa: BLE001
        raise ExtractionError() from e
    lines: list[str] = []
    for n, p in enumerate(doc.paragraphs):
        if n % 200 == 0:
            budget.check()
        t = p.text.strip()
        if not t:
            continue
        style = (p.style.name if p.style is not None else "").lower()
        lines.append(f"# {t}" if style.startswith("heading") or style == "title" else t)
    for table in doc.tables:
        budget.check()
        for row in table.rows:
            r = " | ".join(c.text.strip() for c in row.cells if c.text.strip())
            if r:
                lines.append(r)
    return _sectioned(_clean("\n".join(lines))), 0


def extract_txt(data: bytes) -> tuple[list[dict], int]:
    for enc in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            text = data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    t = _clean(text)
    t = re.sub(r"^#+\s*", "# ", t, flags=re.MULTILINE)
    return _sectioned(_mark_headings(t)), 0


def extract_image(data: bytes) -> tuple[list[dict], int]:
    try:
        from aura_core.extraction import extract_image_ocr

        text = extract_image_ocr(data)
    except Exception as e:  # noqa: BLE001
        raise ExtractionError(SCAN_ERROR) from e
    return [_chunk("image", "img", _mark_headings(text), None)], 1


def _sectioned(text: str, target_words: int = 220) -> list[dict]:
    """Group lines into 'section n' chunks that start at headings or after roughly target_words."""
    chunks: list[dict] = []
    cur: list[str] = []
    words = 0

    def flush():
        nonlocal cur, words
        if cur:
            n = len(chunks) + 1
            chunks.append(_chunk(f"section {n}", f"\u00a7{n}", "\n".join(cur), None))
        cur, words = [], 0

    for ln in text.split("\n"):
        if not ln.strip():
            continue
        if ln.startswith("# ") and words > 0:
            flush()
        elif words >= target_words and not ln.startswith("# "):
            flush()
        cur.append(ln)
        words += len(ln.split())
    flush()
    return chunks


def extract(kind: str, data: bytes, timeout_s: float = DEFAULT_TIMEOUT_S,
            budget: Budget | None = None) -> tuple[list[dict], int]:
    """Returns (chunks, real page/slide count; 0 when the format has no pages). Raises ExtractionError over the time
    budget. Pass `budget` to share one allowance with earlier steps (legacy conversion); otherwise a fresh one starts."""
    budget = budget or Budget(timeout_s)
    budget.check()
    if kind in ("pdf", "pptx", "docx"):
        fn = {"pdf": extract_pdf, "pptx": extract_pptx, "docx": extract_docx}[kind]
        chunks, pages = fn(data, budget)
    else:
        fn = {"txt": extract_txt, "image": extract_image}[kind]
        chunks, pages = fn(data)
    budget.check()
    if sum(len(c["text"].split()) for c in chunks) < 8:
        raise ExtractionError("We couldn't find any readable text in this file.")
    return chunks, pages
