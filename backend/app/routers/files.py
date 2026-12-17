from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..deps import current_user, get_db, get_manager, get_storage, owned_file, owned_subject
from ..errors import ApiError, invalid
from ..services.learning.limits import LIMITS, check_file, page_cap_message, rejection_message
from ..services.processing.extract import count_pages, estimate_pages, kind_of
from ..services.processing.pipeline import ProcessingManager
from ..services.storage import Storage
from ..views import counted_pages, file_view

router = APIRouter()
ROLES = ("material", "past_paper", "syllabus")
NO_FILE = "Choose at least one file to upload."


def _size(f: UploadFile) -> int:
    if f.size is not None:
        return f.size
    f.file.seek(0, 2)
    n = f.file.tell()
    f.file.seek(0)
    return n


@router.get("/subjects/{subject_id}/files", response_model=list[s.SubjectFile])
def list_files(subject_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    sub = owned_subject(db, user, subject_id)
    return [file_view(f) for f in sub.files]


# At most filesPerSubject file parts (and as many role fields) per request: more is refused while parsing, before spooling.
@router.post("/subjects/{subject_id}/files", response_model=s.UploadResponse, status_code=201,
             form_limits={"max_files": LIMITS["filesPerSubject"], "max_fields": LIMITS["filesPerSubject"] + 5})
def upload_files(subject_id: str, response: Response, background: BackgroundTasks,
                 file: list[UploadFile] = File(default=[]), role: list[str] = Form(default=[]),
                 user: m.User = Depends(current_user), db: Session = Depends(get_db),
                 storage: Storage = Depends(get_storage), manager: ProcessingManager = Depends(get_manager)):
    sub = owned_subject(db, user, subject_id)
    if not file:
        raise invalid(NO_FILE)
    count = len(sub.files)
    pages = counted_pages(sub)
    accepted: list[m.SubjectFile] = []
    rejected: list[s.UploadRejection] = []
    for i, up in enumerate(file):
        name = ((up.filename or "file").replace("\\", "/").rsplit("/", 1)[-1] or "file")[-300:]
        size = _size(up)  # size check happens before anything is read into memory
        rej = check_file(name, size, count)
        if rej:
            rejected.append(s.UploadRejection(name=name, reason=rejection_message(rej)))
            continue
        kind = kind_of(name)
        real = count_pages(kind, up.file)  # the real page or slide count; the size estimate is only a fallback
        est = real if real is not None else estimate_pages(kind, size)
        if pages + est > LIMITS["pagesPerSubject"]:
            rejected.append(s.UploadRejection(name=name, reason=page_cap_message(est, pages)))
            continue
        r = role[i] if i < len(role) and role[i] in ROLES else "material"
        row = m.SubjectFile(subject_id=sub.id, name=name, size_bytes=size, role=r, kind=kind, pages=est)
        db.add(row)
        db.flush()
        row.storage_path = storage.rel_path(user.id, sub.id, row.id, name)
        storage.save_stream(row.storage_path, up.file)
        accepted.append(row)
        count += 1
        pages += est
    db.commit()
    for row in accepted:
        manager.submit(row.id, background)
    if rejected:
        response.status_code = 207
    return s.UploadResponse(accepted=[file_view(f) for f in accepted], rejected=rejected)


@router.post("/files/{file_id}/retry", response_model=s.SubjectFile)
def retry_file(file_id: str, background: BackgroundTasks, user: m.User = Depends(current_user), db: Session = Depends(get_db),
               manager: ProcessingManager = Depends(get_manager)):
    f = owned_file(db, user, file_id)
    if f.stage != "failed":
        raise ApiError(409, "invalid", "Only failed files can be retried.")
    f.stage, f.detail, f.error = "queued", "Waiting in line", None
    f.progress_done = f.progress_total = None
    db.commit()
    manager.submit(f.id, background)
    return file_view(f)


@router.delete("/files/{file_id}", status_code=204)
def delete_file(file_id: str, background: BackgroundTasks, user: m.User = Depends(current_user), db: Session = Depends(get_db),
                storage: Storage = Depends(get_storage), manager: ProcessingManager = Depends(get_manager)):
    f = owned_file(db, user, file_id)
    subject_id, had_text, path = f.subject_id, bool(f.chunks_json), f.storage_path
    db.delete(f)
    db.commit()
    storage.delete_file(path)
    if had_text:
        manager.submit_rebuild(subject_id, background)
    return Response(status_code=204)
