# Methodology & Limitations — AI Strategy Simulator V2

> **Disclaimer:** Every rating produced by Version 2 is a **benchmark signal** comparing uploaded financial ratios against an industry aggregate (or future peer pool). It is **not** a credit rating, audit opinion, valuation, or investment advice.

## 1. How Benchmarks Are Built (Formula Parity)
- Industry benchmarks are computed from **raw CMIE corporate-sector sums** (e.g., `ΣPAT / ΣNetWorth`), never by averaging company ratios.
- Published CMIE ratios (`cmie_roe`, `cmie_opm`) are used strictly as **validation targets** during ingestion (`≤ 0.11 pp` parity check), never as benchmark inputs.
- **FY2026 is locked as provisional** (`coverage_ratio = 0.2006 < 0.30`) and is automatically withheld from company ratings and cross-year comparisons.

## 2. How Green / Yellow / Red Signals Work
For each indicator `x`, benchmark `B`, direction `d ∈ {+1, -1}`, and robust dispersion `σ = 1.4826 × MAD`:
1. **Directional gap:** `g = d × (x − B)` (positive always means better than benchmark).
2. **Tolerance band:** `τ = max(κ × σ, floor_abs, ρ × |B|)` (where `κ = 1.0`, `ρ = 0.10` for `industry_history`).
3. **Classification:** `Green` if `g > +τ`, `Red` if `g < −τ`, `Yellow` inside `[−τ, +τ]`.
4. **Safety gates:**
   - Negative equity (`NW ≤ 0`) forces `Strength = Red` and `Overall = Red` (with ROE falling back to ROA).
   - High leverage (`EM > 1.5 × industry EM` and `ROA ≤ industry ROA`) caps `ROE` at `Yellow` (`leverage-driven`).
   - Two consecutive years of negative CFO cap `Strength` and `Efficiency` at `Yellow`.
   - Double-negative `CFO ÷ PAT` (`PAT ≤ 0` and `CFO < 0`) is flagged `loss_and_cash_burn` (never `Green`).
   - Zero finance cost (`finance_cost = 0`) is flagged `debt_free` (strict JSON `null`, never `Infinity`).

## 3. Confidence & Stability
- **Monte-Carlo stability:** 4,000 fixed-seed draws perturb `τ` and coverage-weighted benchmark noise to estimate `P(Green)`, `P(Yellow)`, and `P(Red)`.
- **Six-component confidence:** geometric mean of `data_completeness`, `benchmark_coverage`, `vintage` (`min(benchmark, user)`), `dispersion_source`, `comparability` (`H4`), and `robustness`. Any single component `< 0.30` withholds the overall signal as `Insufficient evidence`.

## 4. Attribution ("Industry Moved" vs "Company Moved")
Two-level LMDI decomposes a company's ROE change (in percentage points, closing basis) into exact additive **industry-wide** and **company-specific** contributions across **Asset Turnover**, **PAT Margin**, and **Leverage (Equity Multiplier)**.

## 5. Privacy Model
- **Ephemeral mode (default):** uploaded statements stay strictly in RAM for 60 minutes (zero DB/disk writes).
- **Saved workspace mode (opt-in):** encrypted with a per-user DEK under PostgreSQL 16 `FORCE ROW LEVEL SECURITY`. Hard delete destroys rows and the DEK (cryptographic erasure) and issues a non-PII SHA-256 receipt.
- **No sensitive logging:** allow-list logger drops company names, filenames, column names, and numeric financial values.
- **Community pool (L3):** dormant and default-off; even if enabled, enforces `k ≥ 10` distinct contributors plus complementary suppression.

## 6. Known Limitations
- CMIE aggregates are size-weighted and predominantly standalone; consolidated filers should interpret gaps with care.
- Market-share HHI is reported as **bounds** (`0–10,000`) covering ~30.5% of the implied market.
- Insights are deterministic **templates only** (no LLM). Forecasting and strategy simulation belong to **Phase 3**.
