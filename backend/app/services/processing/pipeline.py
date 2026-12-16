"""Per-file processing worker and the in-process pool that runs it."""
from __future__ import annotations

import logging
import threading
from concurrent.futures import ThreadPoolExecutor
from typing import Callable

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from ...models import Subject, SubjectFile
from ..ai.base import AIProvider
from ..storage import Storage
from .extract import ExtractionError, GENERIC_ERROR, estimate_pages, extract
from .rebuild import rebuild_subject
from .segment import parse_syllabus, split_questions

log = logging.getLogger("aura.processing")
UNFINISHED = ("queued", "extracting", "ocr", "diagrams")


def _stage(db: Session, f: SubjectFile, stage: str, detail: str, progress: tuple[int, int] | None = None) -> None:
    f.stage, f.detail = stage, detail
    f.progress_done, f.progress_total = progress if progress else (None, None)
    db.commit()


def _done_detail(f: SubjectFile, text: str) -> str:
    if f.role == "past_paper":
        return f"Done \u00b7 {len(split_questions(text))} questions found"
    if f.role == "syllabus":
        return f"Done \u00b7 {len(parse_syllabus(text))} units found"
    unit = "slide" if f.kind == "pptx" else "page"
    return f"{f.pages} {unit}{'' if f.pages == 1 else 's'}"


class ProcessingManager:
    def __init__(self, sessions: sessionmaker, storage: Storage, provider_factory: Callable[[], AIProvider], workers: int):
        self.sessions, self.storage, self.provider_factory = sessions, storage, provider_factory
        self.workers = workers
        self.pool = ThreadPoolExecutor(max_workers=workers, thread_name_prefix="aura-worker") if workers > 0 else None
        self._locks: dict[str, threading.Lock] = {}
        self._guard = threading.Lock()

    @property
    def inline(self) -> bool:
        return self.pool is None

    def _lock(self, subject_id: str) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(subject_id, threading.Lock())

    def submit(self, file_id: str, background=None) -> None:
        """Queue a file. In inline mode (WORKERS=0) run after the response via `background` (a BackgroundTasks) or at once."""
        if self.pool:
            self.pool.submit(self.run, file_id)
        elif background is not None:
            background.add_task(self.run, file_id)
        else:
            self.run(file_id)

    def requeue_unfinished(self) -> int:
        with self.sessions() as db:
            ids = list(db.scalars(select(SubjectFile.id).where(SubjectFile.stage.in_(UNFINISHED))))
        for i in ids:
            self.submit(i)
        return len(ids)

    def shutdown(self) -> None:
        if self.pool:
            self.pool.shutdown(wait=False, cancel_futures=True)

    # -- the work ----------------------------------------------------------------------------
    def run(self, file_id: str) -> None:
        with self.sessions() as db:
            f = db.get(SubjectFile, file_id)
            if f is None:
                return
            try:
                self._process(db, f)
            except Exception:  # noqa: BLE001  one file never affects the others
                log.exception("processing failed for file %s", file_id)
                db.rollback()
                f = db.get(SubjectFile, file_id)
                if f is not None:
                    f.stage, f.detail, f.error = "failed", "Failed", GENERIC_ERROR
                    f.progress_done = f.progress_total = None
                    db.commit()

    def _process(self, db: Session, f: SubjectFile) -> None:
        f.error = None
        _stage(db, f, "extracting", "Extracting text")
        if not f.storage_path or not self.storage.exists(f.storage_path):
            raise ExtractionError()
        data = self.storage.read_bytes(f.storage_path)
        try:
            if f.kind == "image":
                _stage(db, f, "ocr", "Reading text from the image (OCR)")
            chunks, pages = extract(f.kind, data)
        except ExtractionError as e:
            f.stage, f.detail, f.error = "failed", "Failed", e.message
            f.progress_done = f.progress_total = None
            db.commit()
            return
        # diagrams stage: only with a vision provider; the offline provider has none, so it is skipped
        f.chunks_json = chunks
        if pages:
            f.pages = pages
        text = "\n".join(c["text"] for c in chunks)
        f.stage, f.detail = "done", _done_detail(f, text)
        f.progress_done = f.progress_total = None
        db.commit()
        subject = db.get(Subject, f.subject_id)
        if subject is not None:
            with self._lock(subject.id):
                db.refresh(subject)
                rebuild_subject(db, subject, self.provider_factory(), self.storage)

    # -- rebuild only (after a file was deleted) ---------------------------------------------
    def submit_rebuild(self, subject_id: str, background=None) -> None:
        if self.pool:
            self.pool.submit(self._rebuild, subject_id)
        elif background is not None:
            background.add_task(self._rebuild, subject_id)
        else:
            self._rebuild(subject_id)

    def _rebuild(self, subject_id: str) -> None:
        try:
            with self.sessions() as db:
                subject = db.get(Subject, subject_id)
                if subject is not None:
                    with self._lock(subject_id):
                        rebuild_subject(db, subject, self.provider_factory(), self.storage)
        except Exception:  # noqa: BLE001
            log.exception("rebuild failed for subject %s", subject_id)
