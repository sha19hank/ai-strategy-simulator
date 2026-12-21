# Validation Pre-Registration — Version 2 (`rating-spec-0.2.0`)

- **Status:** Release Candidate (`v2.0.0-rc1` — UI polish complete)
- **Date:** 2026-12-21
- **Spec file:** `version2/specs/rating_spec_0.2.0.yaml`

## 1. Pre-Registered Hypotheses (`H1–H5`)

| ID | Hypothesis / Construct | Current Status | Validation / Next Empirical Test |
|---|---|---|---|
| **H1** | Coverage-inflated benchmark noise (`lambda = 1.0`) reliably widens rating uncertainty when sample coverage falls (`coverage < 1.0`). | Implemented & unit-tested | Censoring experiment: randomly drop firms/years from audited panel and check empirical flip coverage. |
| **H2** | Tolerance band `tau = max(kappa * sigma, floor, rel_floor * |B|)` suppresses noise flips while separating true outperformers from underperformers. | Implemented & placebo-tested (`test_validation_suite.py`) | Verify monotonic band widening across `kappa ∈ [0.5, 1.5]` and `rel_floor ∈ [0.0, 0.20]`. |
| **H3** | Equal-weight pillar aggregation (`±0.5` cutoffs) avoids knife-edge flips for 3-indicator pillars (`1G + 2Y = +0.33`). | Implemented & Dirichlet-checked | Sensitivity test across 500 Dirichlet weight draws around equal weights. |
| **H4** | Reference-class fit (`comparability()`) reasonably penalizes extreme size mismatches and undeclared segments. | Implemented (ADR 0002 #7 aligned) | Calibrate `size_orders_of_magnitude_to_zero` & `segment` weights once L2 peer data arrives. |
| **H5** | Users understand `"Benchmark signal"`, confidence scores, and `"Industry moved vs Company moved"` without over-trusting provisional data. | Ready for user study | Structured user comprehension study (out of scope for automated CI). |

## 2. Calibratable Parameters (All in YAML, Never Hard-Coded)

| Parameter | Default | Provenance | Sensitivity Tested |
|---|---:|---|---|
| `kappa.industry_history` | `1.0` | Proposal (calibrate) | `0.5 – 1.5` |
| `kappa.peer_pool` | `0.5` | Proposal (calibrate) | L2 continuity test |
| `rel_floor` | `0.10` | Proposal (calibrate) | `0.00 – 0.20` |
| `coverage_heuristic_lambda` | `1.0` | Heuristic H1 | Unit + MC draws |
| `pillar_thresholds` | `(+0.5, -0.5)` | Proposal | Dirichlet weight sweep |
| `leverage_gate.em_multiple_of_industry` | `1.5` | Proposal | Regression test |
| `confidence.labels` | `0.80 / 0.55` | Proposal | DemoPharma & Tier-0 |
| `confidence.hard_floor_per_component` | `0.30` | Hard floor | FY2026 withheld |
| `wacc_band_pct` | `[10.0, 13.0]` | Sensitivity range | `roic_eva_range` |
| `L3 k_min` | `10` | Anonymity floor | Primary + complementary suppression |

## 3. Non-Negotiable Exact Properties (Enforced in CI)
1. **3F/5F DuPont identity:** `|AT × PM × EM − ROE| < 1e-12` pp.
2. **LMDI & Two-Level additivity:** components sum to `ΔROE` within float tolerance.
3. **Unit invariance:** identical metrics across `inr_million`, `inr_crore`, `inr_lakh`, `inr_thousand`, `inr`.
4. **CMIE accounting gates (§8.4):** all 6 pass before Parquet snapshot publish.
5. **FY2026 provisional lock:** never used for ratings (`coverage_ratio = 0.2006 < 0.30`).
6. **Strict RFC-8259 JSON:** zero `NaN` / `Infinity` emitted from engine or API.
7. **Privacy isolation:** PostgreSQL `FORCE RLS`, `NOBYPASSRLS` roles, per-tenant DEKs, allow-list logger, default-off L3 consent.

## 4. Automated Test Coverage Snapshot
- `version2/tests/validation/test_validation_suite.py`: sensitivity sweeps, 500-draw Dirichlet check, placebos, Hypothesis API fuzzing, path traversal checks, and DemoPharma walkthrough.
- `version2/tests/api/test_polish_features.py`: transposed-table detection/flip, pasted TSV/CSV, formula-injection block, unit hints, all 5 archetypes, `overall_trace`, `pre-gate*`, full `G/Y/R` stability, units, `↓`/`↑` Δ to Green, `negative_cfo_two_years` active cap, `Partial` PDF rows, and `-0.000` elimination.
- Latest verified run: `69 passed, 5 skipped` (live Postgres RLS/account tests skipped only when Docker Postgres on `127.0.0.1:5433` is stopped), `ruff` clean, `mypy` clean, `tsc --noEmit` clean, `next build` `13/13` static pages.
