# Methodology & Limitations — AI Strategy Simulator V2

> **Disclaimer:** Every rating produced by Version 2 is a **benchmark signal** comparing uploaded financial ratios against an industry aggregate (or future peer pool). It is **not** a credit rating, audit opinion, valuation, or investment advice.

## 1. How Benchmarks Are Built (Formula Parity)
- Industry benchmarks are computed from **raw CMIE corporate-sector sums** (e.g., `ΣPAT / ΣNetWorth`), never by averaging company ratios.
- Published CMIE ratios (`cmie_roe`, `cmie_opm`) are used strictly as **validation targets** during ingestion (`≤ 0.11 pp` parity check), never as benchmark inputs.
- **FY2026 is locked as provisional** (`coverage_ratio = 0.2006 < 0.30`) and is automatically withheld from company ratings and cross-year comparisons.
- **Basis reconciliation (`average` vs `closing`):** Current-year stock ratios (`ROE`, `AT`) use **`average`** balances (`(B_t + B_{t−1}) / 2`) when a comparable prior year exists (matching CMIE conventions). Historical volatility (`σ`/`τ`) and Two-Level LMDI `ΔROE` attribution use **`closing`** balances so shifts in reporting firm count never distort trends.

## 2. How Green / Yellow / Red Signals & Pillars Work
For each scored indicator `x`, benchmark `B`, direction `d ∈ {+1, -1}`, and robust dispersion `σ = 1.4826 × MAD`:
1. **Directional gap:** `g = d × (x − B)` (positive always means better than benchmark, even for lower-is-better ratios like `D/E`, `inv_days`, and `rec_days`).
2. **Tolerance band:** `τ = max(κ × σ, floor_abs, ρ × |B|)` (where `κ = 1.0`, `ρ = 0.10` for `industry_history`).
3. **Indicator classification:** `Green (+1)` if `g > +τ`, `Red (−1)` if `g < −τ`, `Yellow (0)` inside `[−τ, +τ]`.
4. **Why 13 benchmark rows vs 11 scored pillar parameters?**
   - **`rd_sales`** (R&D / Sales) has `direction = 0` (**context only**) because higher R&D spend varies structurally by business model (biologics vs generics).
   - **`roa`** (Return on Assets) is not double-counted alongside `ROE = ROA × EM` during normal ratings; instead, it powers the **Leverage Gate** and serves as the fallback when equity is negative/unstable.
5. **Pillar & overall aggregation:** Each pillar averages its indicator scores (`> +0.50` Green, `< −0.50` Red, else Yellow). Overall rules run in strict order:
   1. `< 3` rated pillars OR any confidence check `< 0.30` → **`Insufficient evidence`**
   2. `Strength = Red` OR `≥ 2` pillars Red → **`Red`**
   3. `≥ 3` pillars Green (with `Profitability` & `Strength ≠ Red` and `Strength` present) → **`Green`**
   4. Otherwise → **`Yellow`** (missing `Strength` labels the report **`Partial`** and caps Overall at `Yellow`).
6. **Safety gates & active caps:**
   - Negative equity (`NW ≤ 0`) forces `Strength = Red` and `Overall = Red` (with `ROE` falling back to `ROA`).
   - High leverage (`EM > 1.5 × industry EM` and `ROA ≤ industry ROA`) caps `ROE` at `Yellow` (`leverage-driven`).
   - Two consecutive years of negative CFO cap `Strength` and `Efficiency` at `Yellow` — always surfaced in Notes, Insights, and `overall_trace.overrides` even when those pillars are already Yellow/Red.
   - Double-negative `CFO ÷ PAT` (`PAT ≤ 0` and `CFO < 0`) is flagged `loss_and_cash_burn` (forced `Red`, never `Green`).
   - Zero finance cost (`finance_cost = 0`) is flagged `debt_free` (strict JSON `null`, never `Infinity`).

## 3. Single-Year / Newly Started Companies
- **1 year + `T0` core fields** (`fy`, `sales`, `pat`, `total_assets`, `net_worth`): validates cleanly and computes individual closing-basis ratios (`ROE`, `PAT Margin`, `Asset Turnover`), returning `Insufficient evidence` for Overall (only 2 pillars; requires `≥ 3`).
- **1 year + `T1`/full fields** (adding debt/liquidity/interest): validates cleanly and produces a **full Overall rating** across 3 pillars (`Profitability`, `Strength`, `Efficiency`) on a closing basis (`Growth` unlocks once a 2nd year is supplied).

## 4. Confidence & Stability (Not Business Quality)
- **Signal Stability (`G / Y / R`):** 4,000 fixed-seed Monte-Carlo draws wiggle `τ` and coverage-weighted benchmark noise to measure how stable each indicator's pre-gate classification is (`leverage-driven` rows explicitly display `pre-gate*`).
- **Six-component confidence:** geometric mean of `data_completeness`, `benchmark_coverage`, `vintage` (`min(benchmark, user)`), `dispersion_source`, `comparability` (`H4`), and `robustness`. Measures **data & benchmark reliability — not business quality** (an audited loss-making firm can still have `High` confidence). Any single component `< 0.30` withholds the overall signal.

## 5. Attribution ("Industry Moved" vs "Company Moved")
Two-level LMDI decomposes a company's ROE change (in percentage points, closing basis) into exact additive **industry-wide** and **company-specific** contributions across **Asset Turnover**, **PAT Margin**, and **Leverage (Equity Multiplier)**. When `PAT ≤ 0` or no earlier comparison year exists, attribution is explicitly marked unavailable rather than omitted silently.

## 6. Privacy Model & Peer-Review Contributions
- **Ephemeral mode (default):** uploaded statements stay strictly in RAM for 60 minutes (zero DB/disk writes).
- **Saved workspace mode (opt-in):** encrypted with a per-user DEK under PostgreSQL 16 `FORCE ROW LEVEL SECURITY`. Hard delete destroys rows and the DEK (cryptographic erasure) and issues a non-PII SHA-256 receipt.
- **Local profile presentation:** optional username handle, bio, company, role, location, avatar, and custom banner live strictly in the user's browser (`localStorage`). Passwords are never stored in browser storage.
- **Peer-review contributions (separate from personal saves):** strictly OFF by default; explicit uploads pass the exact hardened `/v1/data-lab/inspect` + `/v1/data-lab/validate` checks before staging so malformed or gibberish files cannot enter review.
- **No sensitive logging:** allow-list logger drops company names, filenames, column names, and numeric financial values.
- **Community pool (L3):** dormant and default-off; even if enabled, enforces `k ≥ 10` distinct contributors plus complementary suppression.

## 7. Known Limitations
- CMIE aggregates are size-weighted and predominantly standalone; consolidated filers should interpret gaps with care.
- Market-share HHI is reported as **bounds** (`0–10,000`) covering ~30.5% of the implied market.
- Insights and Priority Focus pointers (`Closest Wins`, `Priority Drags`, `Path to Upgrade`) are deterministic arithmetic templates — zero LLM text generation. Forecasting and strategy simulation belong to **Phase 3**.
