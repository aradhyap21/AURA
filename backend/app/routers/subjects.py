from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import models as m
from .. import schemas as s
from ..deps import JsonBody, as_dict, current_user, get_db, get_storage, owned_subject
from ..errors import ApiError, invalid
from ..services.learning.limits import LIMITS, rejection_message
from ..services.storage import Storage
from ..views import subject_view

router = APIRouter()
NAME_ERR = "Give your subject a name."


NAME_MAX, TYPE_MAX = 120, 40
# eager loads for subject_view: topics with their progress and the files, in 3 queries instead of 1 + 2N
_VIEW_LOAD = (selectinload(m.Subject.topics).selectinload(m.Topic.progress), selectinload(m.Subject.files))


def _viewable(db: Session, user: m.User, subject_id: str) -> m.Subject:
    owned_subject(db, user, subject_id)
    return db.scalars(select(m.Subject).where(m.Subject.id == subject_id).options(*_VIEW_LOAD)).one()


def _str_or_none(v) -> str | None:
    return v if isinstance(v, str) and v else None


def _name(v) -> str:
    name = v.strip() if isinstance(v, str) else ""
    if not name:
        raise invalid(NAME_ERR)
    if len(name) > NAME_MAX:
        raise invalid(f"Keep the subject name under {NAME_MAX} characters.")
    return name


def _exam_type(v) -> str | None:
    v = _str_or_none(v)
    if v is not None and len(v) > TYPE_MAX:
        raise invalid(f"Keep the exam type under {TYPE_MAX} characters.")
    return v


def _exam_date(v) -> str | None:
    v = _str_or_none(v)
    if v is None:
        return None
    try:  # a plain date or a full ISO timestamp (the web sends either); stored as given
        if len(v) > 40:
            raise ValueError(v)
        datetime.fromisoformat(v.replace("Z", "+00:00"))
        return v
    except ValueError:
        raise invalid("Use a valid exam date (like 2030-01-31).") from None


@router.get("/subjects", response_model=list[s.Subject])
def list_subjects(user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    subs = list(db.scalars(select(m.Subject).where(m.Subject.user_id == user.id).options(*_VIEW_LOAD)))
    subs.sort(key=lambda x: (x.exam_date is None, x.exam_date or ""))
    return [subject_view(x) for x in subs]


@router.post("/subjects", response_model=s.Subject, status_code=201)
def create_subject(body: JsonBody, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    b = as_dict(body) or {}
    name = _name(b.get("name"))
    exam_date, exam_type = _exam_date(b.get("examDate")), _exam_type(b.get("examType"))
    count = db.scalar(select(func.count()).select_from(m.Subject).where(m.Subject.user_id == user.id)) or 0
    if count >= LIMITS["subjects"]:
        raise ApiError(429, "limit_reached", rejection_message("too_many_subjects"), "too_many_subjects")
    sub = m.Subject(user_id=user.id, name=name, exam_date=exam_date, exam_type=exam_type)
    db.add(sub)
    db.commit()
    return subject_view(sub)


@router.get("/subjects/{subject_id}", response_model=s.Subject)
def get_subject(subject_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    return subject_view(_viewable(db, user, subject_id))


@router.patch("/subjects/{subject_id}", response_model=s.Subject)
def patch_subject(subject_id: str, body: JsonBody, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    sub = owned_subject(db, user, subject_id)
    b = as_dict(body) or {}
    if "name" in b:
        sub.name = _name(b["name"])
    if "examDate" in b:
        sub.exam_date = _exam_date(b["examDate"])
    if "examType" in b:
        sub.exam_type = _exam_type(b["examType"])
    db.commit()
    return subject_view(_viewable(db, user, subject_id))


@router.delete("/subjects/{subject_id}", status_code=204)
def delete_subject(subject_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db),
                   storage: Storage = Depends(get_storage)):
    sub = owned_subject(db, user, subject_id)
    db.delete(sub)
    db.commit()
    storage.delete_dir(f"{user.id}/{subject_id}")
    return Response(status_code=204)
