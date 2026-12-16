"""ApiError and handlers that produce {code, message, detail?} bodies."""
from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("aura")
GENERIC = "Something went wrong. Try again."


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, detail: str | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.detail = status, code, message, detail


def body(code: str, message: str, detail: str | None = None) -> dict:
    return {"code": code, "message": message, **({"detail": detail} if detail else {})}


def not_found() -> ApiError:
    return ApiError(404, "not_found", "We could not find that.")


def invalid(message: str, status: int = 400, detail: str | None = None) -> ApiError:
    return ApiError(status, "invalid", message, detail)


def install_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api(_: Request, e: ApiError):
        return JSONResponse(body(e.code, e.message, e.detail), status_code=e.status)

    @app.exception_handler(RequestValidationError)
    async def _val(_: Request, e: RequestValidationError):
        return JSONResponse(body("invalid", "That request wasn't valid. Check it and try again."), status_code=400)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, e: StarletteHTTPException):
        if e.status_code == 404:
            return JSONResponse(body("not_found", "We could not find that."), status_code=404)
        if e.status_code == 401:
            return JSONResponse(body("unauthorized", "Please sign in to continue."), status_code=401)
        if e.status_code < 500:
            return JSONResponse(body("invalid", "That request wasn't valid. Check it and try again."), status_code=e.status_code)
        return JSONResponse(body("server", GENERIC), status_code=e.status_code)

    @app.exception_handler(Exception)
    async def _any(_: Request, e: Exception):
        log.exception("Unhandled error")
        return JSONResponse(body("server", GENERIC), status_code=500)
