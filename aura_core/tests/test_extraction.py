"""Smoke tests: extract text from tiny generated DOCX / PPTX / TXT (and OCR if available)."""
import io
import shutil

import pytest
from docx import Document
from pptx import Presentation

from aura_core.extraction import detect_file_type, extract_full_text

BODY = ("Virtualization is a technology that allows several operating systems to share "
        "one physical machine. A hypervisor manages the virtual machines and isolates them. ")


def _docx() -> bytes:
    d = Document()
    d.add_heading("Virtualization", level=1)
    for _ in range(4):
        d.add_paragraph(BODY)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def _pptx() -> bytes:
    p = Presentation()
    s = p.slides.add_slide(p.slide_layouts[1])
    s.shapes.title.text = "Hypervisors"
    s.placeholders[1].text = BODY
    buf = io.BytesIO()
    p.save(buf)
    return buf.getvalue()


def test_docx():
    text = extract_full_text(_docx(), "docx")
    assert "# Virtualization" in text and "hypervisor" in text


def test_pptx():
    text = extract_full_text(_pptx(), "pptx")
    assert "Hypervisors" in text and "Slide 1" in text


def test_txt():
    assert "hypervisor" in extract_full_text((BODY * 2).encode(), "txt")


def test_detect_file_type():
    assert detect_file_type("", "a.PDF") == "pdf"
    assert detect_file_type("", "a.txt") == "txt"
    assert detect_file_type("image/png", "x") == "image"
    assert detect_file_type("", "n.pptx") == "pptx"
    with pytest.raises(ValueError):
        detect_file_type("application/zip", "a.zip")


def test_image_ocr():
    pytest.importorskip("pytesseract")
    PIL = pytest.importorskip("PIL.Image")
    from PIL import ImageDraw
    if shutil.which("tesseract") is None:
        pytest.skip("tesseract binary missing")
    img = PIL.new("RGB", (600, 100), "white")
    ImageDraw.Draw(img).text((10, 40), "Hypervisor isolates machines", fill="black")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    assert "ypervisor" in extract_full_text(buf.getvalue(), "image")
