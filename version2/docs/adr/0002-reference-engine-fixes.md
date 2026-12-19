# ADR 0002: Planned Fixes to `reference_engine.py` in `version2/engine/`

- **Status:** Accepted
- **Date:** 2026-12-19

## Context
`version2/reference_kit/reference_engine.py` is kept **verbatim** as the executable golden specification. During review and live testing, seven edge-case/wiring defects were identified.

## Decisions (Applied in M1 `version2/engine/`)
1. **Double-negative `CFO ÷ PAT`:** When `pat <= 0` and `cfo < 0`, `cfo / pat` turns positive (e.g. `-100 / -50 = +2.0`) and rates `Green`. Fix: add `cfo_pat_flag` (`loss_and_cash_burn` -> never `Green`; `not_meaningful` when `pat <= 0` and `cfo >= 0`).
2. **Debt-free `icr = inf`:** When `finance_cost == 0`, `ebit / 0` yields `inf`, breaking strict JSON (RFC-8259). Fix: emit JSON-safe `null` with `flag: "debt_free"` and explicit display/rating rule.
3. **User `statement_status` ignored in `vintage`:** `rating_spec_0.2.0.yaml` defines `user_unaudited: 0.7`, but `rate_company()` only checked benchmark vintage. Fix: combine both (`min(benchmark_vintage, user_vintage)`).
4. **Hard-coded `SPEC`:** `reference_engine.py` mirrored YAML constants in Python. Fix: load `version2/specs/rating_spec_0.2.0.yaml` via `engine/spec.py` and compute a deterministic SHA-256 `spec_hash`.
5. **Unused `peer_pool` argument:** `rate_company()` accepted `peer_pool` without changing `sigma` or `dispersion_source`. Fix: decouple `rate_company()` to receive a resolved benchmark object from `BenchmarkProvider`.
6. **Dispersion basis mismatch:** `sigma` uses `closing` basis while FY2018–25 benchmarks use `average` basis. Fix: keep `closing` default for sample-comparability safety, make it configurable in YAML, and expose `dispersion_basis` in rating metadata.
7. **Docstring drift:** `comparability()` docstring referenced `H5` instead of `H4`. Fix: align with Blueprint v3 (`H4` = reference-class fit; `H5` = user study).

## Consequences
- `version2/reference_kit/` stays untouched and all 15/15 original golden tests remain the compatibility baseline.
- Each fix gets dedicated unit and property tests in `version2/tests/`.
