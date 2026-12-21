# Pre-Production Release Checklist — Version 2 (`v2.0.0-rc1`)

## 1. Security, Auth & KMS Swap
- [ ] Replace `OIDC_MODE=local` with production JWKS verifier (Auth0 / Clerk / Supabase Auth) and verify `POST /v1/auth/dev-token` returns `403 DEV_AUTH_DISABLED`.
- [ ] Wire production unique-username / password authentication (via OIDC provider or a dedicated PostgreSQL `users` table migration) before enabling public accounts; never store passwords in browser storage.
- [ ] Replace `KMS_MODE=local` with cloud KMS `KeyWrapper` in an India region (`ap-south-1` Mumbai / `asia-south1`).
- [ ] Rotate and inject strong secrets (`DATABASE_URL`, `OIDC_*`, `KMS_*`) exclusively via secret manager; never commit `.env.local`.
- [ ] Set `NEXT_PUBLIC_CONTACT_EMAIL` in frontend hosting env so the landing Feedback & Review card opens your real inbox.
- [ ] Restrict CORS `allowed_origins` to the exact production frontend domain over TLS.
- [ ] Configure a reverse-proxy rate limiter (Redis/edge) alongside the in-process `RateLimiter`.

## 2. Database & Infrastructure
- [ ] Provision managed PostgreSQL 16 in an India region (aligned with DPDP posture).
- [ ] Run `alembic -c version2/api/db/alembic.ini upgrade head` as migration owner.
- [ ] Create dedicated login credentials bound to `v2_tenant_role` (`NOBYPASSRLS`) and `v2_benchmark_role` (zero access to `tenant.*` / `pool.*`).
- [ ] Confirm automated encrypted backups and verify cryptographic-erasure retention policy for backups.

## 3. Data Licensing & Legal Sign-Off
- [ ] **CMIE Licensing (Owner Q1):** Confirm `CMIE_DISPLAY_MODE=derived_only` is set in production environment (`GET /health` reports `derived_only`; `GET /v1/industries/pharma_in/metrics/sales` returns `403`).
- [ ] Confirm raw CMIE `.xlsx` files, `*.zip` archives, and `version2/data/derived/` snapshots are **never** committed to git or exposed publicly.
- [ ] **DPDP Act Legal Review (Owner Q13):** Review privacy notice, Ephemeral-default wording, peer-review opt-in consent copy, and hard-delete SLA.
- [ ] Verify disclaimer copy (`"Benchmark signal only, not credit ratings or investment advice"`) appears on UI and exported CSV/HTML/PDF reports.

## 4. Acceptance Walkthrough
- [x] Run `python -m version2.ingest.build` → all 6 §8.4 identity gates `PASS` (`FY2026` locked provisional).
- [ ] Open `/` → verify `CurvedHubNav` (no line at rest, curved blue line shoots on click), balanced 3-step cards, and blue Feedback & Review card.
- [ ] Open `/overview` → FY2025 headline ROE `15.52%`, LMDI bridge (`+3.21 pp`), bounded HHI, hatched FY2026 ribbon, Evidence Drawer hashes visible.
- [ ] Open `/research`, `/benchmarks`, `/methods`, `/coverage`, `/peers` → confirm lowercase `σ` / `τ` headers, hover tooltips, `Tolerance Band Simulator`, `T0–T3` layer bar, and `L0–L3` ladder render without console errors.
- [ ] Open `/data-lab` → test header-only dry run, full upload, pasted table, transposed flip, metadata auto-fill, single-year `T0` vs `T1+` guidance, and inline missing-field hint.
- [ ] Open `/rate` → verify all 5 archetypes (`DemoPharma`, `DebtFreeBiotech`, `HighLeverageMaker`, `LossBurnAPI`, `Tier0Startup`):
  - `DemoPharma`: `Yellow`, `High (0.865)`, ΔROE `-1.065 / +0.175 / -0.890 pp`.
  - `DebtFreeBiotech`: `debt_free (n/m)` ICR flag & distinct ROE/PM/attribution vs DemoPharma.
  - `HighLeverageMaker`: `Red`, `roe` capped `Yellow [leverage-driven]`, `pre-gate*` label in PDF, no `-0.000`.
  - `LossBurnAPI`: `loss_and_cash_burn` (Red), `icr` floor breach, `negative_cfo_two_years` cap surfaced, attribution-unavailable note in PDF.
  - `Tier0Startup`: `Partial` badge in UI & PDF, explicit `Not assessed (missing)` Strength row, capped ≤ Yellow.
  - Confirm CSV download (`unit`, `ratio_basis`, `dispersion_basis`) and print-ready PDF layout.
- [ ] Open `/account` → test `#profile` (avatar + custom banner upload), `#saved` (with Postgres running: Save → reload → Open → Delete), `#privacy` (OFF-by-default toggle + validated peer-review CSV upload + Export JSON + Hard delete SHA-256 receipt), and `#settings` (`Edit profile` subsection + device-local defaults).
- [ ] Run `python -m pytest -q version2/tests`, `ruff`, `mypy`, `npm --prefix version2/web run typecheck`, and `npm --prefix version2/web run build` (with `next dev` stopped).
- [ ] Confirm `version1/` and `version2/reference_kit/` remain untouched.
