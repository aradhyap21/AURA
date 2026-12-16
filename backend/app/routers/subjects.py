from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..deps import current_user, get_db, get_storage, owned_subject
from ..errors import ApiError, invalid
from ..services.learning.limits import LIMITS, rejection_message
from ..services.storage import Storage
from ..views import subject_view

router = APIRouter()
NAME_ERR = "Give your subject a name."


def _str_or_none(v) -> str | None:
    return v if isinstance(v, str) and v else None


async def _body(request: Request) -> dict:
    try:
        b = await request.json()
    except Exception:  # noqa: BLE001
        return {}
    return b if isinstance(b, dict) else {}


@router.get("/subjects", response_model=list[s.Subject])
def list_subjects(user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    subs = list(db.scalars(select(m.Subject).where(m.Subject.user_id == user.id)))
    subs.sort(key=lambda x: (x.exam_date is None, x.exam_date or ""))
    return [subject_view(x) for x in subs]


@router.post("/subjects", response_model=s.Subject, status_code=201)
async def create_subject(request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    b = await _body(request)
    name = b.get("name").strip() if isinstance(b.get("name"), str) else ""
    if not name:
        raise invalid(NAME_ERR)
    count = db.scalar(select(func.count()).select_from(m.Subject).where(m.Subject.user_id == user.id)) or 0
    if count >= LIMITS["subjects"]:
        raise ApiError(429, "limit_reached", rejection_message("too_many_subjects"), "too_many_subjects")
    sub = m.Subject(user_id=user.id, name=name[:200], exam_date=_str_or_none(b.get("examDate")), exam_type=_str_or_none(b.get("examType")))
    db.add(sub)
    db.commit()
    return subject_view(sub)


@router.get("/subjects/{subject_id}", response_model=s.Subject)
def get_subject(subject_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    return subject_view(owned_subject(db, user, subject_id))


@router.patch("/subjects/{subject_id}", response_model=s.Subject)
async def patch_subject(subject_id: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    sub = owned_subject(db, user, subject_id)
    b = await _body(request)
    if "name" in b:
        name = b["name"].strip() if isinstance(b["name"], str) else ""
        if not name:
            raise invalid(NAME_ERR)
        sub.name = name[:200]
    if "examDate" in b:
        sub.exam_date = _str_or_none(b["examDate"])
    if "examType" in b:
        sub.exam_type = _str_or_none(b["examType"])
    db.commit()
    return subject_view(sub)


@router.delete("/subjects/{subject_id}", status_code=204)
def delete_subject(subject_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db),
                   storage: Storage = Depends(get_storage)):
    sub = owned_subject(db, user, subject_id)
    db.delete(sub)
    db.commit()
    storage.delete_dir(f"{user.id}/{subject_id}")
    return Response(status_code=204)
