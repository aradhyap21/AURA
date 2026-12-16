"""Single source of 'today' (UTC) so the daily Ask limit can be tested across midnight."""
from __future__ import annotations

from datetime import date, datetime, timezone


def now() -> datetime:
    return datetime.now(timezone.utc)


def today() -> date:
    return now().date()
