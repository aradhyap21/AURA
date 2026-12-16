from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..deps import current_user, get_db
from ..services.learning.limits import LIMITS

router = APIRouter()


@router.get("/me/usage", response_model=s.Usage)
def usage(user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    today = datetime.now(timezone.utc).date()
    n = db.scalar(select(func.count()).select_from(m.Subject).where(m.Subject.user_id == user.id)) or 0
    row = db.get(m.AskUsage, (user.id, today))
    return s.Usage(subjects=n, ask_today=row.count if row else 0, limits=s.Limits(
        subjects=LIMITS["subjects"], files_per_subject=LIMITS["filesPerSubject"], pages_per_subject=LIMITS["pagesPerSubject"],
        file_size_bytes=LIMITS["fileSizeBytes"], ask_per_day=LIMITS["askPerDay"]))
