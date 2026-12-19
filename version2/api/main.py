"""FastAPI application factory for Version 2."""
from __future__ import annotations

import time
import uuid
from collections.abc import Awaitable, Callable
from pathlib import Path

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session, sessionmaker

from version2.api.auth import create_oidc_verifier
from version2.api.config import Settings
from version2.api.db import create_db_engine, create_session_factory, run_migrations
from version2.api.errors import problem_response, register_exception_handlers
from version2.api.privacy import KeyWrapper, SafeLogger, create_key_wrapper
from version2.api.ratelimit import RateLimiter, RateLimitExceeded
from version2.api.repos import BenchmarkRepo
from version2.api.routes.data_lab import router as data_lab_router
from version2.api.routes.industry import router as industry_router
from version2.api.routes.peers import router as peers_router
from version2.api.routes.sessions import router as sessions_router
from version2.api.routes.workspaces import router as workspaces_router
from version2.api.sessions import EphemeralSessionStore
from version2.ingest.publisher import DEFAULT_DERIVED_DIR


def create_app(
    settings: Settings | None = None,
    derived_dir: Path | None = None,
    allowed_origins: list[str] | None = None,
    key_wrapper: KeyWrapper | None = None,
    session_factory: sessionmaker[Session] | None = None,
) -> FastAPI:
    """Build and configure the FastAPI application instance."""
    cfg = settings or Settings.from_env()
    logger = SafeLogger()
    limiter = RateLimiter(max_requests=cfg.rate_limit_per_minute, window_seconds=60.0)
    repo = BenchmarkRepo(derived_dir=derived_dir or DEFAULT_DERIVED_DIR, pack_id="pharma_in")
    ephemeral_store = EphemeralSessionStore(ttl_seconds=cfg.ephemeral_ttl_seconds)
    oidc_verifier = create_oidc_verifier(
        oidc_mode=cfg.oidc_mode,
        secret=cfg.oidc_local_secret,
        issuer=cfg.oidc_issuer,
        audience=cfg.oidc_audience,
    )
    kms = key_wrapper or create_key_wrapper(
        kms_mode=cfg.kms_mode,
        master_key_b64=cfg.kms_local_master_key_b64,
    )

    sf_holder: dict[str, sessionmaker[Session] | None] = {"sf": session_factory}

    def get_session_factory() -> sessionmaker[Session]:
        sf = sf_holder["sf"]
        if sf is None:
            run_migrations(cfg.database_url)
            sf = create_session_factory(create_db_engine(cfg.database_url))
            sf_holder["sf"] = sf
        return sf

    app = FastAPI(
        title="AI Strategy Simulator — V2 API",
        version="0.2.0",
        description="Indian pharmaceutical industry intelligence and BYO-company rating API.",
    )
    app.state.settings = cfg
    app.state.logger = logger
    app.state.rate_limiter = limiter
    app.state.benchmark_repo = repo
    app.state.ephemeral_store = ephemeral_store
    app.state.oidc_verifier = oidc_verifier
    app.state.key_wrapper = kms
    app.state.get_session_factory = get_session_factory

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins or ["http://localhost:3000", "http://127.0.0.1:3000"],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-Id"],
    )

    @app.middleware("http")
    async def request_guard_and_log(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        req_id = request.headers.get("X-Request-Id") or f"req_{uuid.uuid4().hex[:12]}"
        client_ip = request.client.host if request.client else "unknown"
        start = time.monotonic()
        try:
            limiter.check(client_ip)
        except RateLimitExceeded as exc:
            return problem_response(429, "RATE_LIMITED", "Too many requests", str(exc), request.url.path)

        response = await call_next(request)
        duration_ms = round((time.monotonic() - start) * 1000.0, 2)
        response.headers["X-Request-Id"] = req_id
        logger.info(
            "http_request",
            request_id=req_id,
            route=request.url.path,
            method=request.method,
            status_code=response.status_code,
            duration_ms=duration_ms,
            mode=cfg.cmie_display_mode,
        )
        return response

    register_exception_handlers(app, logger)
    app.include_router(industry_router)
    app.include_router(data_lab_router)
    app.include_router(sessions_router)
    app.include_router(workspaces_router)
    app.include_router(peers_router)
    return app


app = create_app()
