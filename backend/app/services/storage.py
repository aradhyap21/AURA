"""Local file storage. The only module that touches the disk (swap for Supabase Storage later)."""
from __future__ import annotations

import io
import re
import shutil
from pathlib import Path
from typing import BinaryIO

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
_SAFE = re.compile(r"[^A-Za-z0-9._-]+")


def safe_name(name: str) -> str:
    base = name.replace("\\", "/").rsplit("/", 1)[-1]
    cleaned = _SAFE.sub("_", base).strip("._") or "file"
    return cleaned[:120]


class Storage:
    def __init__(self, root: Path):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    # -- paths ---------------------------------------------------------------------------------
    def _abs(self, rel: str) -> Path:
        p = (self.root / rel).resolve()
        if self.root != p and self.root not in p.parents:
            raise ValueError("path escapes storage root")
        return p

    @staticmethod
    def rel_path(user_id: str, subject_id: str, file_id: str, name: str) -> str:
        return f"{user_id}/{subject_id}/{file_id}-{safe_name(name)}"

    # -- files ---------------------------------------------------------------------------------
    def save_stream(self, rel: str, src: BinaryIO) -> int:
        dest = self._abs(rel)
        dest.parent.mkdir(parents=True, exist_ok=True)
        size = 0
        with open(dest, "wb") as out:
            while chunk := src.read(1024 * 1024):
                out.write(chunk)
                size += len(chunk)
        return size

    def write_bytes(self, rel: str, data: bytes) -> None:
        dest = self._abs(rel)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)

    def read_bytes(self, rel: str) -> bytes:
        return self._abs(rel).read_bytes()

    def exists(self, rel: str) -> bool:
        return bool(rel) and self._abs(rel).is_file()

    def delete_file(self, rel: str) -> None:
        if not rel:
            return
        p = self._abs(rel)
        p.unlink(missing_ok=True)
        for img in p.parent.glob(glob_escape(p.name) + ".p*.png"):
            img.unlink(missing_ok=True)

    def delete_dir(self, rel: str) -> None:
        if rel:
            shutil.rmtree(self._abs(rel), ignore_errors=True)

    # -- source images -------------------------------------------------------------------------
    def resolve_image(self, image_path: str | None) -> Path | None:
        if not image_path:
            return None
        if image_path.startswith("static:"):
            p = (STATIC_DIR / image_path[len("static:"):]).resolve()
            return p if STATIC_DIR in p.parents and p.is_file() else None
        try:
            p = self._abs(image_path)
        except ValueError:
            return None
        return p if p.is_file() else None

    def render_pdf_page(self, rel: str, page_no: int) -> str | None:
        """Render a PDF page to PNG next to the file. Returns the storage-relative image path or None."""
        out_rel = f"{rel}.p{page_no}.png"
        if self.exists(out_rel):
            return out_rel
        try:
            import pdfplumber

            with pdfplumber.open(self._abs(rel)) as pdf:
                if page_no < 1 or page_no > len(pdf.pages):
                    return None
                buf = io.BytesIO()
                pdf.pages[page_no - 1].to_image(resolution=110).original.save(buf, format="PNG")
            self.write_bytes(out_rel, buf.getvalue())
            return out_rel
        except Exception:  # rendering is optional: only the caption is shown without it
            return None


def glob_escape(s: str) -> str:
    return re.sub(r"([\[\]*?])", r"[\1]", s)
