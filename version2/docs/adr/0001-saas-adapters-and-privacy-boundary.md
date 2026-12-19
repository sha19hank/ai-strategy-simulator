# ADR 0001: Upfront SaaS Architecture with Pluggable Auth & KMS Adapters

- **Status:** Accepted
- **Date:** 2026-12-19

## Context
Version 2 is designed as a **hosted multi-user SaaS from day one** with strict user-data isolation (PostgreSQL Row-Level Security, per-user envelope encryption, OIDC auth, append-only consent log, hard delete receipts, and zero leakage into logs or benchmarks).

## Decision
1. Keep `version2/engine/` and `version2/ingest/` **100% database-free and auth-free** so mathematical and data-integrity development stays fast and testable in plain `pytest`.
2. Ship **real PostgreSQL 16 + RLS + typed repository separation (`BenchmarkRepo` vs `WorkspaceRepo`) + envelope encryption** starting in M3 (before any user-upload endpoint ships).
3. Place **Auth** (`OIDCVerifier`) and **KMS** (`KeyWrapper`) behind thin single-file adapter interfaces:
   - Local dev / CI uses a local mock JWT issuer and an AES-GCM local master key wrapper.
   - Production swaps environment variables to point at real OIDC (e.g. Supabase Auth / Auth0 / Clerk) and cloud KMS (e.g. AWS/GCP KMS in India region) with zero route/repo changes.
4. Enforce `CMIE_DISPLAY_MODE` (`full` local/private, `derived_only` public default) server-side in API serialization.

## Consequences
- Zero architectural rewrite when going live.
- Fast local debugging and CI with no cloud credentials required.
- Vendor choice (OIDC/KMS/hosting) remains deferred until pre-production without blocking M0–M3.
