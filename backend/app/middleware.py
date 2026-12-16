"""Pure ASGI middleware: request size limits and a catch-all that keeps the 500 inside CORS."""
from __future__ import annotations

import json
import logging

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .errors import GENERIC, body

log = logging.getLogger("aura")
TOO_LARGE = "Upload too large."


class _TooLarge(BaseException):  # BaseException so FastAPI's body-parsing `except Exception` cannot turn it into a 400
    pass


async def _send_json(send: Send, status: int, payload: dict) -> None:
    data = json.dumps(payload).encode()
    await send({"type": "http.response.start", "status": status,
                "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(data)).encode())]})
    await send({"type": "http.response.body", "body": data})


class BodyLimitMiddleware:
    """413 when a body is over `max_bytes` (any type) or `max_json_bytes` (application/json).

    Checked on Content-Length up front and again on the bytes actually received, so chunked bodies cannot slip past."""

    def __init__(self, app: ASGIApp, max_bytes: int, max_json_bytes: int):
        self.app, self.max_bytes, self.max_json_bytes = app, max_bytes, max_json_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] in ("GET", "HEAD", "OPTIONS"):
            return await self.app(scope, receive, send)
        headers = {k.lower(): v for k, v in scope["headers"]}
        is_json = headers.get(b"content-type", b"").lower().startswith(b"application/json")
        limit = self.max_json_bytes if is_json else self.max_bytes
        declared = headers.get(b"content-length")
        if declared is not None:
            try:
                too_big = int(declared) > limit
            except ValueError:
                too_big = True
            if too_big:
                return await _send_json(send, 413, body("invalid", TOO_LARGE))
        seen = 0
        started = False

        async def counting_receive() -> Message:
            nonlocal seen
            msg = await receive()
            if msg["type"] == "http.request":
                seen += len(msg.get("body", b""))
                if seen > limit:
                    raise _TooLarge()
            return msg

        async def tracking_send(msg: Message) -> None:
            nonlocal started
            started = started or msg["type"] == "http.response.start"
            await send(msg)

        try:
            await self.app(scope, counting_receive, tracking_send)
        except _TooLarge:
            if not started:
                await _send_json(send, 413, body("invalid", TOO_LARGE))


class CatchAllMiddleware:
    """Turns an unhandled exception into the standard 500 body. Added inside CORSMiddleware so the response keeps its CORS headers."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        started = False

        async def tracking_send(msg: Message) -> None:
            nonlocal started
            started = started or msg["type"] == "http.response.start"
            await send(msg)

        try:
            await self.app(scope, receive, tracking_send)
        except Exception:  # noqa: BLE001
            log.exception("Unhandled error")
            if not started:
                await _send_json(send, 500, body("server", GENERIC))
