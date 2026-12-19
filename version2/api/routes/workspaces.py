"""Authenticated workspace, consent, export, hard-delete, and local dev-auth routes (M8)."""
from __future__ import annotations

import json
import re
from dataclasses import asdict
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from version2.api.auth import AuthError, AuthPrincipal, LocalJWTVerifier
from version2.api.display import sanitize_json
from version2.api.errors import ApiProblemError
from version2.api.repos import WorkspaceRepo

router = APIRouter()

_SAFE_TENANT_RE = re.compile(r"^[a-zA-Z0-9_-]{2,64}$")


class DevTokenRequest(BaseModel):
    """Local dev/CI JWT issuance request (disabled when OIDC_MODE != 'local')."""

    email_alias: str = Field(min_length=2, max_length=64)


class SaveWorkspaceRequest(BaseModel):
    """Persist an active Ephemeral session into the caller's encrypted workspace."""

    session_id: str = Field(min_length=4, max_length=128)
    label: str = Field(min_length=1, max_length=80)


class ConsentRequest(BaseModel):
    """Append-only consent decision (default off)."""

    scope: str = Field(default="pool_contribution", pattern=r"^[a-z_]{3,40}$")
    granted: bool
    policy_version: str = Field(default="v1", max_length=20)


def _require_principal(request: Request) -> AuthPrincipal:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise ApiProblemError(
            status=401,
            code="AUTH_REQUIRED",
            title="Authentication required",
            detail="Provide a valid Authorization: Bearer <token> header.",
        )
    token = auth_header[7:].strip()
    try:
        principal: AuthPrincipal = request.app.state.oidc_verifier.verify(token)
        return principal
    except AuthError as exc:
        raise ApiProblemError(
            status=401,
            code="INVALID_TOKEN",
            title="Invalid bearer token",
            detail=str(exc),
        ) from exc


def _workspace_repo(request: Request, tenant_id: str) -> WorkspaceRepo:
    session_factory = request.app.state.get_session_factory()
    return WorkspaceRepo(
        session_factory=session_factory,
        key_wrapper=request.app.state.key_wrapper,
        tenant_id=tenant_id,
        pool_feature_enabled=request.app.state.settings.allow_pool_contributions,
    )


@router.post("/v1/auth/dev-token", tags=["auth"])
def issue_dev_token(body: DevTokenRequest, request: Request) -> JSONResponse:
    """Mint a local HS256 JWT strictly when OIDC_MODE == 'local' (never enabled in prod)."""
    settings = request.app.state.settings
    verifier = request.app.state.oidc_verifier
    if settings.oidc_mode != "local" or not isinstance(verifier, LocalJWTVerifier):
        raise ApiProblemError(
            status=403,
            code="DEV_AUTH_DISABLED",
            title="Developer auth disabled",
            detail="Local dev tokens are disabled outside OIDC_MODE=local.",
        )
    slug = re.sub(r"[^a-zA-Z0-9_-]", "_", body.email_alias.strip().lower()).strip("_")
    if not _SAFE_TENANT_RE.match(slug):
        raise ApiProblemError(
            status=400,
            code="INVALID_ALIAS",
            title="Invalid account alias",
            detail="Alias must be 2-64 alphanumeric characters.",
        )
    tenant_id = f"t_{slug}"
    token = verifier.issue_token(subject=slug, tenant_id=tenant_id, expires_in_seconds=3600)
    return JSONResponse(
        content={
            "access_token": token,
            "token_type": "bearer",
            "tenant_id": tenant_id,
            "oidc_mode": settings.oidc_mode,
        }
    )


@router.post("/v1/workspaces", tags=["workspaces"])
def save_workspace(body: SaveWorkspaceRequest, request: Request) -> JSONResponse:
    """Encrypt and save an Ephemeral session under the authenticated tenant (RLS + DEK)."""
    principal = _require_principal(request)
    sess = request.app.state.ephemeral_store.get(body.session_id)
    if sess is None:
        raise ApiProblemError(
            status=404,
            code="SESSION_NOT_FOUND",
            title="Session not found",
            detail="Ephemeral session does not exist or has expired.",
        )
    payload = dict(sess.payload)
    payload["mode"] = "saved"
    repo = _workspace_repo(request, principal.tenant_id)
    wid = repo.save_workspace(label=body.label.strip(), payload=payload)
    return JSONResponse(
        status_code=201,
        content={"workspace_id": wid, "label": body.label.strip(), "privacy_mode": "saved"},
    )


@router.get("/v1/workspaces", tags=["workspaces"])
def list_workspaces(request: Request) -> JSONResponse:
    """List workspaces belonging strictly to the signed-in tenant."""
    principal = _require_principal(request)
    repo = _workspace_repo(request, principal.tenant_id)
    items: list[dict[str, Any]] = []
    for wid in repo.list_workspace_ids():
        rec = repo.get_workspace(wid)
        if rec is None:
            continue
        rows = rec.payload.get("rows") or []
        fys = sorted(int(r["fy"]) for r in rows if "fy" in r)
        items.append(
            {
                "workspace_id": rec.workspace_id,
                "label": rec.label,
                "years": fys,
                "basis": rec.payload.get("basis", "standalone"),
                "statement_status": rec.payload.get("statement_status", "audited"),
            }
        )
    return JSONResponse(content={"workspaces": items})


@router.post("/v1/workspaces/{workspace_id}/load", tags=["workspaces"])
def load_workspace_to_session(workspace_id: str, request: Request) -> JSONResponse:
    """Decrypt a saved workspace into a transient Ephemeral session for rating."""
    principal = _require_principal(request)
    repo = _workspace_repo(request, principal.tenant_id)
    rec = repo.get_workspace(workspace_id)
    if rec is None:
        raise ApiProblemError(
            status=404,
            code="WORKSPACE_NOT_FOUND",
            title="Workspace not found",
            detail="Workspace does not exist for this account.",
        )
    sess = request.app.state.ephemeral_store.create(rec.payload)
    rows = rec.payload.get("rows") or []
    fys = sorted(int(r["fy"]) for r in rows if "fy" in r)
    return JSONResponse(
        content={
            "session_id": sess.session_id,
            "workspace_id": rec.workspace_id,
            "company_name": rec.payload.get("company_name") or rec.label,
            "available_fys": fys,
            "privacy_mode": "saved",
        }
    )


@router.delete("/v1/workspaces/{workspace_id}", tags=["workspaces"])
def delete_workspace(workspace_id: str, request: Request) -> JSONResponse:
    """Delete a single workspace owned by the authenticated tenant."""
    principal = _require_principal(request)
    repo = _workspace_repo(request, principal.tenant_id)
    deleted = repo.delete_workspace(workspace_id)
    if not deleted:
        raise ApiProblemError(
            status=404,
            code="WORKSPACE_NOT_FOUND",
            title="Workspace not found",
            detail="Workspace does not exist for this account.",
        )
    return JSONResponse(content={"deleted": True, "workspace_id": workspace_id})


@router.get("/v1/account/inventory", tags=["account"])
def account_inventory(request: Request) -> JSONResponse:
    """Return privacy inventory: saved count, consent state, KMS/OIDC mode."""
    principal = _require_principal(request)
    settings = request.app.state.settings
    repo = _workspace_repo(request, principal.tenant_id)
    return JSONResponse(
        content={
            "tenant_id": principal.tenant_id,
            "saved_workspace_count": len(repo.list_workspace_ids()),
            "pool_opt_in": repo.has_pool_opt_in(),
            "l3_feature_enabled": settings.allow_pool_contributions,
            "kms_key_id": request.app.state.key_wrapper.key_id,
            "oidc_mode": settings.oidc_mode,
            "default_privacy_mode": "ephemeral",
        }
    )


@router.post("/v1/account/consent", tags=["account"])
def record_account_consent(body: ConsentRequest, request: Request) -> JSONResponse:
    """Append a consent decision to tenant.consent_log (append-only, default off)."""
    principal = _require_principal(request)
    repo = _workspace_repo(request, principal.tenant_id)
    cid = repo.record_consent(body.scope, body.granted, body.policy_version)
    return JSONResponse(
        content={
            "consent_id": cid,
            "scope": body.scope,
            "granted": body.granted,
            "policy_version": body.policy_version,
        }
    )


@router.get("/v1/account/export", tags=["account"])
def export_account_data(request: Request) -> Response:
    """Export all decrypted tenant workspaces and consent state as a JSON download."""
    principal = _require_principal(request)
    repo = _workspace_repo(request, principal.tenant_id)
    workspaces: list[dict[str, Any]] = []
    for wid in repo.list_workspace_ids():
        rec = repo.get_workspace(wid)
        if rec is not None:
            workspaces.append(
                {"workspace_id": rec.workspace_id, "label": rec.label, "payload": rec.payload}
            )
    bundle = sanitize_json(
        {
            "tenant_id": principal.tenant_id,
            "pool_opt_in": repo.has_pool_opt_in(),
            "workspaces": workspaces,
        }
    )
    return Response(
        content=json.dumps(bundle, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="account_export.json"'},
    )


@router.delete("/v1/account", tags=["account"])
def delete_account(request: Request) -> JSONResponse:
    """Hard delete all tenant rows + destroy DEK (cryptographic erasure) and return receipt."""
    principal = _require_principal(request)
    repo = _workspace_repo(request, principal.tenant_id)
    receipt = repo.hard_delete()
    return JSONResponse(content=asdict(receipt))
