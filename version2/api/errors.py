"""RFC-7807 Problem Details error helpers and FastAPI exception handlers."""
from __future__ import annotations

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from version2.api.privacy import SafeLogger
from version2.api.ratelimit import RateLimitExceeded


class ApiProblemError(Exception):
    """Typed error rendered as RFC-7807 application/problem+json."""

    def __init__(
        self,
        status: int,
        code: str,
        title: str,
        detail: str,
    ) -> None:
        super().__init__(detail)
        self.status = status
        self.code = code
        self.title = title
        self.detail = detail


def problem_response(
    status: int,
    code: str,
    title: str,
    detail: str,
    instance: str | None = None,
) -> JSONResponse:
    """Build an RFC-7807 Problem Details response."""
    body: dict[str, Any] = {
        "type": f"https://aistrategy.local/problems/{code.lower()}",
        "title": title,
        "status": status,
        "code": code,
        "detail": detail,
    }
    if instance is not None:
        body["instance"] = instance
    return JSONResponse(status_code=status, content=body, media_type="application/problem+json")


def register_exception_handlers(app: FastAPI, logger: SafeLogger) -> None:
    """Register RFC-7807 handlers that never leak raw user data or tracebacks."""

    @app.exception_handler(ApiProblemError)
    async def handle_api_problem(request: Request, exc: ApiProblemError) -> JSONResponse:
        logger.warning(
            "api_problem",
            route=request.url.path,
            method=request.method,
            status_code=exc.status,
            error_code=exc.code,
        )
        return problem_response(exc.status, exc.code, exc.title, exc.detail, request.url.path)

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exc(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        logger.warning(
            "http_error",
            route=request.url.path,
            method=request.method,
            status_code=exc.status_code,
        )
        return problem_response(
            exc.status_code,
            f"HTTP_{exc.status_code}",
            "Request error",
            str(exc.detail),
            request.url.path,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_exc(request: Request, exc: RequestValidationError) -> JSONResponse:
        logger.warning(
            "validation_error",
            route=request.url.path,
            method=request.method,
            status_code=422,
            error_code="INVALID_REQUEST",
        )
        return problem_response(
            422,
            "INVALID_REQUEST",
            "Request validation failed",
            "One or more query or path parameters are invalid.",
            request.url.path,
        )

    @app.exception_handler(RateLimitExceeded)
    async def handle_rate_limit(request: Request, exc: RateLimitExceeded) -> JSONResponse:
        return problem_response(
            429,
            "RATE_LIMITED",
            "Too many requests",
            str(exc),
            request.url.path,
        )

    @app.exception_handler(FileNotFoundError)
    async def handle_not_found(request: Request, exc: FileNotFoundError) -> JSONResponse:
        return problem_response(
            404,
            "SNAPSHOT_NOT_FOUND",
            "Benchmark snapshot unavailable",
            str(exc),
            request.url.path,
        )
