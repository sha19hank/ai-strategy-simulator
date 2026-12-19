# Pre-Production Release Checklist — Version 2 (`v2.0.0-rc1`)

## 1. Security, Auth & KMS Swap
- [ ] Replace `OIDC_MODE=local` with production JWKS verifier (Auth0 / Clerk / Supabase Auth) and verify `POST /v1/auth/dev-token` returns `403 DEV_AUTH_DISABLED`.
- [ ] Replace `KMS_MODE=local` with cloud KMS `KeyWrapper` in an India region (`ap-south-1` Mumbai / `asia-south1`).
- [ ] Rotate and inject strong secrets (`DATABASE_URL`, `OIDC_*`, `KMS_*`) exclusively via secret manager; never commit `.env.local`.
- [ ] Restrict CORS `allowed_origins` to the exact production frontend domain over TLS.
- [ ] Configure a reverse-proxy rate limiter (Redis/edge) alongside the in-process `RateLimiter`.

## 2. Database & Infrastructure
- [ ] Provision managed PostgreSQL 16 in an India region (aligned with DPDP posture).
- [ ] Run `alembic -c version2/api/db/alembic.ini upgrade head` as migration owner.
- [ ] Create dedicated login credentials bound to `v2_tenant_role` (`NOBYPASSRLS`) and `v2_benchmark_role` (zero access to `tenant.*` / `pool.*`).
- [ ] Confirm automated encrypted backups and verify cryptographic-erasure retention policy for backups.

## 3. Data Licensing & Legal Sign-Off
- [ ] **CMIE Licensing (Owner Q1):** Confirm `CMIE_DISPLAY_MODE=derived_only` is set in production environment (`GET /health` reports `derived_only`; `GET /v1/industries/pharma_in/metrics/sales` returns `403`).
- [ ] Confirm raw CMIE `.xlsx` files and `*.zip` archives are **never** deployed to public servers or committed to git.
- [ ] **DPDP Act Legal Review (Owner Q13):** Review privacy notice, Ephemeral-default wording, consent log copy, and hard-delete SLA.
- [ ] Verify disclaimer copy (`"Benchmark signal only, not credit ratings or investment advice"`) appears on UI and exported reports.

## 4. Acceptance Walkthrough (`DemoPharma`)
- [ ] Run `python -m version2.ingest.build` → all 6 §8.4 identity gates `PASS` (`FY2026` locked provisional).
- [ ] Open `/` → FY2025 headline ROE `15.52%`, LMDI bridge (`+3.21 pp`), bounded HHI, hatched FY2026 ribbon, Evidence Drawer hashes visible.
- [ ] Open `/data-lab` → test header-only dry run, full upload, unit confirmation, unlock ladder, and validation warnings.
- [ ] Open `/rate` → click **Try DemoPharma sample** → confirm `Yellow`, `High (0.865)`, two-level attribution `-1.065 / +0.175 / -0.890 pp`, CSV download, and clean 2-page PDF print layout.
- [ ] Open `/account` → sign in → Save → reload → Export JSON → Hard delete → confirm non-PII SHA-256 `deletion_receipt` and `0` rows remaining.
- [ ] Run `npm --prefix version2/web run typecheck` and `npm --prefix version2/web run build`.
- [ ] Confirm `version1/` and `version2/reference_kit/` remain untouched.
