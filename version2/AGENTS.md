# Rules for Coding Agents — Version 2 (`version2/`)

1. **Do not modify `version1/`.** Phase 1 / Version 1 is frozen at commit `559b954`.
2. **Read `version2/docs/ECONOMICS.md` and `version2/docs/adr/`** before writing engine, ingestion, or rating logic.
3. **`version2/engine/` must stay pure:** no file/DB/network I/O, no global mutable state, no wall-clock reads. Random seeds are explicit parameters.
4. **Keep `version2/reference_kit/` verbatim.** Never edit it to make tests pass. Any intentional divergence in `version2/engine/` requires a short ADR in `version2/docs/adr/` and its own regression test.
5. **Never hard-code thresholds, floors, `kappa`, `rel_floor`, or confidence cut-offs.** Load them from `version2/specs/*.yaml` through `engine/spec.py` with a deterministic SHA-256 `spec_hash`. Changing any value bumps the spec version.
6. **Formula parity:** Benchmarks must be computed from raw industry aggregates (or peer rows) using the **same metric functions** as user uploads. Published CMIE ratios (`cmie_published_reference.csv`) are validation targets only.
7. **FY2026 provisional rule:** Never rate a company against FY2026 (coverage ratio `0.20 < 0.30`), never compare FY2026 levels with earlier years, and never use average balances across FY2025 -> FY2026.
8. **Privacy rules (non-negotiable):**
   - Never log user financial values, column names, file names, or company names.
   - `user_private` rows must never enter shared tables, caches, benchmarks, analytics, or prompts.
   - Ephemeral mode (default) must not reach any durable persistence call.
   - Enforce separation via typed repositories (`BenchmarkRepo` vs `WorkspaceRepo(tenant_id)`) and PostgreSQL RLS (`tenant.*` schema).
   - Keep `CMIE_DISPLAY_MODE` gating server-side (`full` locally/privately, `derived_only` default for public hosting).
9. **Fail explicitly:** Unknown or invalid inputs produce explicit errors or `"Insufficient evidence"`, never silent `Red`, never silent imputation, never `Infinity`/`NaN` in JSON outputs.
10. **Provenance everywhere:** Every rating carries `method_version`, `spec_hash`, `data_version`, `benchmark_id`, and `engine_version`.
11. **Do not add dependencies** without pinning versions in the unified root `requirements.txt` (Python) or `version2/web/package.json` (frontend) and noting the licence.
12. **Frontend dev hygiene (`version2/web/`):** Never run `next build` while `next dev` is running (shared `.next/` folder causes webpack chunk mismatches); run `npm --prefix version2/web run typecheck` during active dev sessions and `build` only when `next dev` is stopped.
13. **Honest report & UI labels:** Always display canonical units (`%`, `×`, `d`), reconcile `average` (ratios) vs `closing` (`σ`/attribution) bases, clarify Confidence = reliability (not business quality), show missing core pillars explicitly (`Not assessed (missing)`), and never imply a rating colour on neutral archetype cards before a company is rated.
