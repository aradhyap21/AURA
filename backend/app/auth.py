"""Bearer parsing, demo tokens, Supabase JWT verification, signed image tokens."""
from __future__ import annotations

import hashlib
import hmac
import re
import time
from dataclasses import dataclass

import jwt

from .config import Settings
from .errors import ApiError

_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
UNAUTH = ("unauthorized", "Please sign in to continue.")


@dataclass(frozen=True)
class AuthUser:
    id: str
    email: str | None = None
    name: str | None = None


def _unauthorized() -> ApiError:
    return ApiError(401, *UNAUTH)


def bearer_token(header: str | None) -> str | None:
    if not header:
        return None
    m = re.match(r"^Bearer\s+(.+)$", header.strip(), re.IGNORECASE)
    return m.group(1).strip() if m else None


def authenticate_token(token: str | None, settings: Settings) -> AuthUser:
    if not token:
        raise _unauthorized()
    if token.startswith("demo."):
        uid = token[5:]
        if settings.allow_demo_auth and _ID_RE.match(uid):
            return AuthUser(uid)
        raise _unauthorized()
    if not settings.supabase_jwt_secret:
        raise _unauthorized()
    try:
        claims = jwt.decode(
            token, settings.supabase_jwt_secret, algorithms=["HS256"], audience="authenticated",
            options={"require": ["exp", "sub"]},
        )
    except jwt.PyJWTError:
        raise _unauthorized()
    sub = claims.get("sub")
    if not isinstance(sub, str) or not sub or len(sub) > 64:
        raise _unauthorized()
    meta = claims.get("user_metadata") or {}
    name = meta.get("full_name") or meta.get("name") if isinstance(meta, dict) else None
    return AuthUser(sub, claims.get("email"), name if isinstance(name, str) else None)


def authenticate(header: str | None, settings: Settings) -> AuthUser:
    return authenticate_token(bearer_token(header), settings)


# ---- signed source image tokens: "<expiry>.<hmac>" ---------------------------------------------

IMAGE_TTL_SECONDS = 3600


def _mac(secret: str, source_id: str, exp: int) -> str:
    return hmac.new(secret.encode(), f"{source_id}:{exp}".encode(), hashlib.sha256).hexdigest()


def sign_image_token(settings: Settings, source_id: str, now: float | None = None) -> str:
    exp = int((now if now is not None else time.time()) + IMAGE_TTL_SECONDS)
    return f"{exp}.{_mac(settings.image_signing_secret, source_id, exp)}"


def verify_image_token(settings: Settings, source_id: str, token: str | None, now: float | None = None) -> bool:
    if not token or "." not in token:
        return False
    exp_s, mac = token.split(".", 1)
    try:
        exp = int(exp_s)
    except ValueError:
        return False
    if exp < (now if now is not None else time.time()):
        return False
    return hmac.compare_digest(mac, _mac(settings.image_signing_secret, source_id, exp))
