# Economic & Mathematical Specification — Version 2 (Phase 2)

**AI Strategy Simulator — Indian Pharmaceutical Industry Intelligence & BYO-Company Rating**  
**Method version:** `rating-spec-0.2.0` · **Engine version:** `0.2.0`  
**Golden reference:** `version2/reference_kit/` (keep verbatim; do not edit)  
**Configurable defaults:** `version2/specs/rating_spec_0.2.0.yaml`

---

## 1. Purpose, Scope & Core Principle

Version 2 analyzes **observed corporate financial statements** (not simulated unit-level prices and quantities—that belongs to **Phase 3**, while Version 1's unit-cost oligopoly stays frozen in `version1/`).

Every calculation rests on **four rules**:
1. **Formula parity:** The industry benchmark and a user's uploaded company run through the **exact same Python functions** on raw canonical inputs. Published CMIE ratios (`cmie_published_reference.csv`) are **validation targets only**, never benchmark inputs.
2. **Never rate silently on thin evidence:** Missing data, low coverage, or extreme edge cases produce explicit flags or grey **`Insufficient evidence`**—never silent `Red` and never silent imputation.
3. **Descriptive, not advice:** Signals (`Green / Yellow / Red`), probabilities, and *distance-to-Green* are arithmetic comparisons against a benchmark—never credit ratings, valuations, or investment advice.
4. **No hard-coded thresholds:** Every tolerance multiplier, floor, cut-off, and gate weight lives in `version2/specs/rating_spec_0.2.0.yaml` and is hashed into `spec_hash` for reproducibility.

### Exact vs Calibratable Tagging
- **[Exact]** — Accounting identity, mathematical theorem, or verified value from `reference_kit/`. Changing it is a bug.
- **[Default / Calibrate]** — Judgemental threshold or heuristic (stored in YAML). Sensitivity-tested in M9 (`test_validation_suite.py`) and ready to calibrate once an L2 peer pool exists.

---

## 2. Units, Fiscal Years & Basis Policy (`average` vs `closing`)

### 2.1 Internal Units **[Exact]**
All monetary figures are normalized internally to **₹ million** (`Rs. million`), and percentages are stored in **percentage points** (so `15.52` means `15.52%`, not `0.1552`). Ratios (like turnover or current ratio) are plain numbers.

| Input unit | Multiplier to ₹ million | Example |
|---|---:|---|
| `inr_million` | `1.0` | `12,600` → `12,600` |
| `inr_crore` | `10.0` | `1,260 Cr` → `12,600` |
| `inr_lakh` | `0.1` | `126,000 lakh` → `12,600` |
| `inr_thousand` | `0.001` | `12,600,000` → `12,600` |
| `inr` | `1e-6` | `12,600,000,000` → `12,600` |
| `usd_million` | **Refused** | Requires explicit FX assumption |

`fy` is the integer year in which the Indian fiscal year **ends** (`FY2025` = 1 Apr 2024 to 31 Mar 2025).

### 2.2 Basis Policy (`auto`: Average vs Closing Balance) **[Exact]**
Flow items (Sales, PAT) happen *over* a year, while balance-sheet items (Total Assets, Net Worth) are snapshots at *year-end*. Pairing a flow with the **average** of opening and closing balances $\frac{X_t + X_{t-1}}{2}$ is economically cleaner—and matches CMIE's published ROE within **0.10 pp** across FY2018–FY2025.

**Rule:** For fiscal year $t$, use **`average`** if and only if:
1. Year $t-1$ exists in the dataset, **and**
2. (For industry rows) the sample of reporting companies is comparable:
   $$0.9 \le \frac{\text{count}_t}{\text{count}_{t-1}} \le 1.1$$

Otherwise use **`closing`** ($X_t$). The company uses the **same basis** as the industry benchmark for that year.

**Simple example — the FY2026 trap:**
- In FY2025, `537` companies reported; in FY2026 (early-reporter subset), only `126` reported.
- Count ratio = $126 / 537 = \mathbf{0.2346}$, far outside `[0.9, 1.1]`.
- Averaging FY2025's 537-firm net worth with FY2026's 126-firm net worth artificially drops industry ROE to **`9.15%`** (vs CMIE's like-for-like `12.59%`).
- `basis_policy("auto")` automatically switches FY2026 to **`closing`**, giving **`11.81%`**—and the confidence hard floor (`coverage = 0.20 < 0.30`) still withholds FY2026 from rating any company.

---

## 3. Canonical Financial Ratios

Let $A$ = Assets (`avg` or `closing` per §2.2), $N$ = Net Worth (`avg` or `closing`), and $\text{EBIT} = \text{PBT} + \text{Finance Cost}$. All definitions are **[Exact]**.

| Metric ID | Formula | Meaning | Simple Example (`DemoPharma`, FY2025) |
|---|---|---|---|
| `roe` | $\dfrac{\text{PAT}}{N} \times 100$ | Return earned per ₹100 of owner equity | `2,050 / ((9,600+10,900)/2) × 100` = **`20.00%`** |
| `pm` | $\dfrac{\text{PAT}}{\text{Sales}} \times 100$ | Final net profit kept per ₹100 of sales (includes non-operating income) | `2,050 / 12,600 × 100` = **`16.27%`** |
| `op_margin` | $\dfrac{\text{PBT} + \text{FinCost} + \text{Depr} - \text{OtherInc} - \text{Excep}}{\text{Sales}} \times 100$ | Core operating margin, stripped of treasury & one-offs | `(2,733+260+760-230-0) / 12,600 × 100` = **`27.96%`** |
| `at` | $\dfrac{\text{Sales}}{A}$ | Rupees of sales generated per ₹1 of assets | `12,600 / ((14,500+15,800)/2)` = **`0.83×`** |
| `em` | $\dfrac{A}{N}$ | Financial leverage (assets supported per ₹1 of equity) | `15,150 / 10,250` = **`1.48×`** |
| `roa` | $\dfrac{\text{PAT}}{A} \times 100$ | Unlevered return on all assets (fallback when equity is weak) | `2,050 / 15,150 × 100` = **`13.53%`** |
| `ebit_margin` | $\dfrac{\text{EBIT}}{\text{Sales}} \times 100$ | Operating profit before interest & tax (5-factor) | `(2,733+260) / 12,600 × 100` = **`23.75%`** |
| `int_burden` | $\dfrac{\text{PBT}}{\text{EBIT}}$ | Fraction of EBIT left after paying interest (`1.0` = no interest) | `2,733 / 2,993` = **`0.913`** |
| `tax_burden` | $\dfrac{\text{PAT}}{\text{PBT}}$ | Fraction of pre-tax profit left after tax | `2,050 / 2,733` = **`0.750`** |
| `de` | $\dfrac{\text{Total Borrowings}}{\text{Closing NW}}$ | Debt per ₹1 of equity (lower is safer) | `2,500 / 10,900` = **`0.23`** |
| `current_ratio` | $\dfrac{\text{Current Assets}}{\text{Current Liabilities}}$ | Short-term assets covering short-term obligations | `8,600 / 4,000` = **`2.15×`** |
| `icr` | $\dfrac{\text{EBIT}}{\text{Finance Cost}}$ | How many times EBIT covers interest expense | `2,993 / 260` = **`11.51×`** |
| `cfo_pat` | $\dfrac{\text{CFO}}{\text{PAT}}$ | Cash backing of accounting profit (`< 1` = earnings not fully collected in cash) | `1,900 / 2,050` = **`0.93`** |
| `rd_sales` | $\dfrac{\text{R\&D Expense}}{\text{Sales}} \times 100$ | Innovation intensity (**context only — no colour**) | `880 / 12,600 × 100` = **`6.98%`** |
| `inv_days` | $\dfrac{\text{Closing Inventories}}{\text{Sales}} \times 365$ | Days of sales sitting in inventory (lower is faster) | `2,100 / 12,600 × 365` = **`60.8 days`** |
| `rec_days` | $\dfrac{\text{Closing Receivables}}{\text{Sales}} \times 365$ | Days to collect cash from customers (lower is faster) | `3,200 / 12,600 × 365` = **`92.7 days`** |
| `sales_growth` | Company: $\left(\frac{S_t}{S_{t-1}} - 1\right) \times 100$ · Industry: **CMIE matched-sample YoY** | Top-line growth without sample-drop distortion | `(12,600/11,200 - 1) × 100` = **`12.50%`** |

### Key Edge-Case & Ratio Fixes in `version2/engine/` (ADR 0002)
- **Why compute `op_margin` instead of copying CMIE's?** CMIE's published operating margin (`PBDITA net of P&E&OI&FI ÷ sales`) gave `20.8%` in FY2017, while the formula computable from standard statements gives `22.5%` on the *same* raw aggregates (a **1.6–4.6 pp** definition gap). Computing both sides with the same formula eliminates this bias.
- **Negative equity (`NW <= 0`):** `roe` and `em` are flagged `not_meaningful`; Profitability falls back to `roa`; Strength and Overall are forced **`Red`** (unless benchmark coverage `< 0.30`).
- **Near-zero equity (`0 < NW < 5% of Total Assets`):** `roe` is flagged `unstable` (displayed greyed; rated on `roa`).
- **Loss-making (`PAT < 0`, `NW > 0`):** `roe` is flagged `loss_making` (rated **`Red`**).
- **Double-negative `CFO ÷ PAT` *(V2 fix)*:** If `PAT = -50` and `CFO = -100`, naive division gives `+2.0` (looks `Green`!). V2 flags `loss_and_cash_burn` (**never `Green`**); if `PAT <= 0` and `CFO >= 0`, flag `not_meaningful`.
- **Debt-free company `ICR` *(V2 fix)*:** If `Finance Cost == 0`, naive division gives `inf` (breaks strict JSON). V2 stores `value: null` with `flag: "debt_free"`.
- **FY2026 sales growth:** Naive level change across FY2025 (537 firms) → FY2026 (126 firms) gives **`-45.8%`**; CMIE's matched-sample like-for-like YoY gives **`+2.73%`**. Always use `sales_growth_lfl` for industry rows.

---

## 4. DuPont Decomposition (3-Factor & 5-Factor)

### 4.1 Three-Factor Identity **[Exact]**
$$\text{ROE} = \text{Asset Turnover} \times \text{PAT Margin} \times \text{Equity Multiplier}$$
$$\frac{\text{PAT}}{N} = \frac{\text{Sales}}{A} \times \frac{\text{PAT}}{\text{Sales}} \times \frac{A}{N}$$

**Simple example (`DemoPharma`, FY2025, avg basis):**
$$0.8317 \times 16.2698\% \times 1.4780 = \mathbf{20.00\%}$$
Exact to $10^{-14}$ whenever all three use the same basis.

### 4.2 Five-Factor Drill-Down **[Exact]**
$$\text{ROE} = \underbrace{\frac{\text{PAT}}{\text{PBT}}}_{\text{Tax burden}} \times \underbrace{\frac{\text{PBT}}{\text{EBIT}}}_{\text{Interest burden}} \times \underbrace{\frac{\text{EBIT}}{\text{Sales}}}_{\text{EBIT margin}} \times \underbrace{\frac{\text{Sales}}{A}}_{\text{Asset turnover}} \times \underbrace{\frac{A}{N}}_{\text{Equity multiplier}}$$

Groups cleanly into three blocks:
- **Operating:** $\text{EBIT margin} \times \text{Asset turnover}$
- **Financing:** $\text{Interest burden} \times \text{Equity multiplier}$
- **Tax:** $\text{Tax burden}$

A **`"leverage-driven"`** tag fires if financing accounts for `> 50%` of a positive $\Delta\text{ROE}$.

---

## 5. Exact Attribution Math (LMDI, Relative DuPont & Two-Level)

Plain differences ($\Delta\text{AT} \cdot \text{PM} \cdot \text{EM}$) leave awkward cross-terms and depend on which factor you move first. Using **logs** with the **logarithmic mean** eliminates all cross-terms and path-dependence **[Exact]**.

### 5.1 Logarithmic Mean
$$L(a, b) = \begin{cases} a & \text{if } |a - b| < 10^{-12} \\ \dfrac{a - b}{\ln a - \ln b} & \text{otherwise} \end{cases}$$

*(Requires $a, b > 0$; if either ROE is non-positive, log decomposition is withheld and shown as plain factor deltas instead.)*

### 5.2 Time LMDI (How One Entity's ROE Changed)
$$\Delta\text{ROE} = L(\text{ROE}_1, \text{ROE}_0) \cdot \left[\ln\frac{\text{AT}_1}{\text{AT}_0} + \ln\frac{\text{PM}_1}{\text{PM}_0} + \ln\frac{\text{EM}_1}{\text{EM}_0}\right]$$

**Worked example — Indian Pharma Industry, FY2017 → FY2025 (closing basis):**
- ROE moved from **`11.31%`** → **`14.51%`** ($\Delta\text{ROE} = \mathbf{+3.21\text{ pp}}$).
- 3-factor split:
  - Profit margin (`pm`): **`+5.74 pp`**
  - Asset turnover (`at`): **`-0.31 pp`**
  - Equity multiplier (`em`): **`-2.22 pp`** *(deleveraged — dragged ROE down!)*
  - Sum: `5.737 - 0.311 - 2.220 = +3.206 pp` **(exact)**.
- 5-factor split (same total `+3.206 pp`):
  - EBIT margin **`+4.51`** + Interest burden **`+1.06`** + Tax burden **`+0.17`** + AT **`-0.31`** + EM **`-2.22`**.
  - *Reading:* a high-quality expansion—driven by operating margins and lower debt/interest, **not** leverage.

### 5.3 Relative DuPont (Company vs Industry, Same Year & Basis)
$$\ln\frac{\text{ROE}_c}{\text{ROE}_i} = \ln\frac{\text{AT}_c}{\text{AT}_i} + \ln\frac{\text{PM}_c}{\text{PM}_i} + \ln\frac{\text{EM}_c}{\text{EM}_i}$$

**Worked example — `DemoPharma` vs Industry, FY2025 (avg basis):**
- ROE `20.00%` vs `15.52%` → $\ln(20.00 / 15.52) = \mathbf{+0.2535}$ log-points.
- Asset turnover: **`+0.3651`** (`0.83` vs `0.58` — main reason ROE is high!)
- PAT margin: **`-0.1032`** (`16.27%` vs `18.04%` — slight drag)
- Equity multiplier: **`-0.0084`** (`1.48` vs `1.49` — essentially identical)
- Sum: `0.3651 - 0.1032 - 0.0084 = +0.2535` **(exact)**.

### 5.4 Two-Level Attribution ("Industry Moved" vs "Company Moved")
For a company moving from year $y_0$ to $y_1$, let $L = L(\text{ROE}_{c,1}, \text{ROE}_{c,0})$. For each factor $f \in \{\text{at}, \text{pm}, \text{em}\}$:
$$\text{industry}_f = L \cdot \ln\frac{f_{i,1}}{f_{i,0}}, \qquad \text{specific}_f = L \cdot \left(\ln\frac{f_{c,1}}{f_{c,0}} - \ln\frac{f_{i,1}}{f_{i,0}}\right)$$

**Worked example — `DemoPharma`, FY2021 → FY2025 (closing basis, $\Delta\text{ROE}_c = -0.890\text{ pp}$):**

| Factor | Industry-wide (pp) | Company-specific (pp) | Total (pp) |
|---|---:|---:|---:|
| Asset turnover (`at`) | `-1.192` | `+1.554` | `+0.362` |
| PAT margin (`pm`) | `+1.724` | `+0.566` | `+2.291` |
| Equity multiplier (`em`) | `-1.597` | `-1.945` | `-3.542` |
| **Sum** | **`-1.065`** | **`+0.175`** | **`-0.890`** |

*Reading:* The industry headwind cost `DemoPharma` `-1.06 pp`, while company-specific execution added `+0.18 pp` (stronger turnover and margin, offset by faster deleveraging).

---

## 6. Optional Economic Profit / EVA Spread

From the owner's handwritten formula `[(Price − Unit Cost) × Sales] − Cost of Capital`: it is dimensionally valid only when "Sales" means **units ($Q$)** and "Cost of Capital" is a rupee **capital charge** ($\text{WACC} \times \text{IC}$). Using accounting statements:

$$\text{ROIC} = \frac{\text{EBIT} \times (1 - t_{\text{eff}})}{\text{Avg Capital Employed}}, \qquad \text{EVA} = (\text{ROIC} - \text{WACC}) \times \text{IC}$$

- **[Default / Calibrate]:** WACC is shown as an assumed **band (`10% – 13%`)**, never a point estimate.
- **FY2025 industry check:** ROIC proxy = **`14.1%`**, so the estimated economic-profit spread is **`+1.1%` to `+4.1%`** *(clearly labelled as sensitivity range)*.

---

## 7. Industry Market Structure & Bounded HHI

Because CMIE's market-share file covers only **34 firms (~30.5% of the implied market in FY2025)** and contains parent/subsidiary overlaps, a point-estimate HHI would be misleading. Version 2 reports **bounds** on the standard `0–10,000` scale **[Exact bounds under the largest-firm assumption]**:

$$\text{HHI}_{\text{lower}} = \sum_{j \in \text{panel}} s_j^2, \qquad \text{HHI}_{\text{upper}} = \text{HHI}_{\text{lower}} + \left(100 - \sum_{j \in \text{panel}} s_j\right) \cdot s_{\max}$$

**Simple intuition:** If the top 34 firms sum to `30.5%` and the largest firm holds `s_max = 2.74%` (Dr. Reddy's, FY2025), the absolute worst-case concentration happens if the remaining `69.5%` were packed into firms *each* as large as `2.74%`:
- Panel-only lower bound: **`41–54`** (FY2017–FY2025)
- Worst-case upper bound: **`225–295`** (FY2025 `≈ 231`)
- Even `295` is far below the conventional `1,500` threshold → robustly **highly fragmented**.

**Share-vs-Growth Identity:**
$$\Delta s_j \approx s_{j, t-1} \cdot \frac{g_j - g_{\text{market}}}{1 + g_{\text{market}}}$$

---

## 8. Green / Yellow / Red Rating System (7-Step Pipeline)

The handwritten rule (`>` Green, `=` Yellow, `<` Red) almost never produces Yellow on continuous numbers. Version 2 preserves it as the limit $\tau \to 0$ and replaces exact equality with a statistically grounded **tolerance band**.

### Step 1 — Directional Gap **[Exact]**
$$g = d \cdot (x - B)$$
where $d = +1$ (higher better) or $d = -1$ (lower better). Positive $g$ **always** means better than benchmark.

### Step 2 — Robust Dispersion Scale ($\sigma$) **[Exact]**
$$\sigma = 1.4826 \times \text{median}\big(|h - \text{median}(h)|\big)$$
- Why `1.4826 × MAD` instead of standard deviation? One crazy year (like a COVID spike or GST shift) blows up std dev, while MAD stays stable. The constant `1.4826` rescales MAD so it equals standard deviation for a normal distribution.
- **Today (`industry_history`):** $h$ = audited industry years with `coverage_ratio >= 0.5` (requires `>= 5` years), computed on `closing` basis for sample-comparability safety *(exposed as `dispersion_basis` per ADR 0002)*.
- **Later (`peer_pool`, L2):** $h$ = comparable peers in the same year and peer group (`>= 5` peers; full peer rating at `>= 15`).

### Step 3 — Tolerance Band ($\tau$) & Signal Classification **[Default / Calibrate]**
$$\tau = \max\big(\kappa \cdot \sigma,\;\; \text{floor}_{\text{abs}},\;\; \rho \cdot |B|\big)$$

- **$\kappa$:** `1.0` for `industry_history` (wider, because time-series spread is narrower than cross-company spread) or `0.5` for `peer_pool`.
- **$\rho$:** `0.10` (**10% of $|B|$**, applied only to `industry_history`) — ensures tiny percentage differences don't trigger false signals.
- **$\text{floor}_{\text{abs}}$:** minimum practically meaningful gap in the metric's own unit.

**Colour rule:**
- **`Green`** if $g > +\tau$
- **`Yellow`** if $-\tau \le g \le +\tau$
- **`Red`** if $g < -\tau$

**Simple example (ROE, FY2025):**
- Industry benchmark $B = 15.52\%$, $\sigma = 2.624\text{ pp}$, floor $= 1.00$, $10\%\text{ of }B = 1.552$.
- $\tau = \max(1.0 \times 2.624,\; 1.00,\; 1.552) = \mathbf{2.624\text{ pp}}$.
- Above `15.52 + 2.62 = 18.14%` → **Green** · `12.90%` to `18.14%` → **Yellow** · Below `12.90%` → **Red**.
- `DemoPharma` ROE `20.00%` → $g = +4.48 > 2.62$ → **Green**.

### Verified FY2025 Threshold Table (All 12 Indicators, `industry_history`)

| Pillar | Indicator | Dir ($d$) | $B$ (FY25) | $\sigma$ | Abs floor | `10% × \|B\|` | Final $\tau$ (driver) | Critical floor |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Profitability | `roe` (%) | +1 | `15.52` | `2.624` | `1.00` | `1.552` | **`2.624`** (`sigma`) | — |
| Profitability | `pm` (%) | +1 | `18.04` | `3.479` | `1.00` | `1.804` | **`3.479`** (`sigma`) | — |
| Profitability | `op_margin` (%) | +1 | `27.19` | `2.657` | `1.00` | `2.719` | **`2.719`** (`rel_10%`) | — |
| Growth | `sales_growth` (%) | +1 | `10.46` | `7.591` | `2.00` | `1.046` | **`7.591`** (`sigma`) | — |
| Strength | `de` | −1 | `0.18` | `0.066` | `0.05` | `0.018` | **`0.066`** (`sigma`) | — |
| Strength | `icr` (×) | +1 | `12.83` | `3.438` | `1.00` | `1.283` | **`3.438`** (`sigma`) | **`< 1.5×`** |
| Strength | `current_ratio` (×) | +1 | `2.15` | `0.263` | `0.10` | `0.215` | **`0.263`** (`sigma`) | **`< 1.0`** |
| Efficiency | `at` | +1 | `0.58` | `0.018` | `0.03` | `0.058` | **`0.058`** (`rel_10%`) | — |
| Efficiency | `cfo_pat` | +1 | `0.90` | `0.120` | `0.10` | `0.090` | **`0.120`** (`sigma`) | — |
| Efficiency | `inv_days` | −1 | `80.48` | `2.300` | `5.00` | `8.048` | **`8.048`** (`rel_10%`) | — |
| Efficiency | `rec_days` | −1 | `108.62` | `8.424` | `5.00` | `10.862` | **`10.862`** (`rel_10%`) | — |
| *Context only* | `rd_sales` (%) | 0 | `4.19` | `0.304` | `0.50` | `0.419` | `0.500` (`n/a`) | — |

### Step 4 — Pillar Aggregation (Equal Weights) **[Default / Calibrate]**
Map `Green = +1`, `Yellow = 0`, `Red = -1`. Take the mean score across rated indicators in each pillar:
- **`Green`** if score **`> +0.5`**
- **`Red`** if score **`< -0.5`**
- **`Yellow`** otherwise (`-0.5` to `+0.5` inclusive)

**Why `±0.5` instead of `±0.33`:** For a 3-indicator pillar like Profitability, `1 Green + 2 Yellow = +0.333`, which sat exactly on the v0.1 cutoff. Using `±0.5` requires a clear majority (`2 Green + 1 Yellow = +0.67` or `3 Green = +1.0`).

*Example (`DemoPharma`):*
- Profitability: `ROE (+1), PM (0), OPM (0)` → mean `+0.33` → **Yellow**.
- Efficiency: `AT (+1), CFO/PAT (0), Inv (+1), Rec (+1)` → mean `+0.75` → **Green**.

### Step 5 — Safety Gates & Overall Signal **[Default / Calibrate]**
1. **Critical indicator breach:** `icr < 1.5×` or `current_ratio < 1.0` caps that pillar at **Yellow**.
2. **Leverage gate:** If `ROE == Green` **and** `company EM > 1.5 × industry EM` **and** `company ROA <= industry ROA` → cap ROE at **Yellow**, tagged `"leverage-driven"`.
3. **Negative equity (`NW <= 0`):** Forces `Strength = Red` and `Overall = Red` (unless withheld for benchmark coverage `< 0.30`).
4. **Two consecutive years negative CFO:** Caps `Strength` and `Efficiency` at **Yellow**.
5. **Double-negative `CFO ÷ PAT` *(ADR 0002)*:** Never allowed to read `Green`.
6. **Overall signal rule (evaluated in order):**
   - `< 3` pillars rateable → **`Insufficient evidence`**
   - `Strength == Red` **or** `>= 2` pillars are `Red` → **`Red`**
   - `Profitability != Red` **and** `Strength != Red` **and** `>= 3` pillars are `Green` → **`Green`**
   - Otherwise → **`Yellow`** *(and if `Strength` is missing—e.g. Tier-0 upload—cap Overall at **Yellow**, labelled `partial`)*

---

## 9. Rating Probability & Distance-to-Green

### 9.1 Monte-Carlo Rating Probability **[Default / Calibrate]**
To show whether a signal is rock-solid or sitting right on a cliff edge, run **4,000 draws** (fixed seed `7`) perturbing:
1. Tolerance multiplier: $k \sim \text{Uniform}(0.5, 1.5)$, so $\tau_m = \max(\kappa \cdot k_m \cdot \sigma,\; \text{floor}_{\text{abs}},\; \rho \cdot |B|)$
2. Coverage-inflated benchmark noise:
   $$b_m \sim \mathcal{N}\!\left(B,\;\; \big[\lambda \cdot \sigma \cdot (1 - \min(\text{coverage}, 1))\big]^2\right), \quad \lambda = 1.0$$

Classify each draw → output `P(Green)`, `P(Yellow)`, `P(Red)` and `modal_prob = max(probs)`.
- *Simple intuition:* At full coverage (`1.0`), benchmark noise is zero and only tolerance uncertainty remains. At `0.5` coverage, benchmark noise widens significantly, pulling borderline colours toward lower `modal_prob`.

### 9.2 Distance-to-Green **[Exact arithmetic]**
If an indicator is not yet Green, how far must $x$ move (in its own unit) to touch the Green boundary?
$$\Delta x_{\text{to Green}} = d \cdot \max(0,\; \tau - g) \quad (\text{0 if already Green})$$

**Example (`DemoPharma` PAT margin, FY2025):**
- `x = 16.27%`, `B = 18.04%`, `gap = -1.77 pp`, `tau = 3.48 pp`, `d = +1`.
- $\Delta x = +1 \times (3.48 - (-1.77)) = \mathbf{+5.25\text{ pp}}$ (to `21.52%`).
- For Debt/Equity (`d = -1`), a negative $\Delta x$ (`-0.12`) means debt/equity would need to *fall* by `0.12`. Always phrased as arithmetic, never advice.

---

## 10. Six-Component Confidence Score & Reference-Class Fit

Confidence combines 6 components in `[0, 1]` using the **geometric mean** **[Exact aggregation]**:
$$C = \left(\prod_{i=1}^{6} c_i\right)^{1/6}$$

**Why geometric mean instead of simple average?** With a simple average, five `1.0`s hide a `0.1` (`avg = 0.85`, falsely "High"). With a geometric mean, a single weak link sharply pulls $C$ down (`0.1^(1/6) = 0.68`)—plus our hard floor catches anything `< 0.30`.

| Component | Formula / Values | `DemoPharma` FY2025 |
|---|---|---:|
| `data_completeness` | $0.5 \cdot \dfrac{\text{pillars rated}}{4} + 0.5 \cdot \dfrac{\text{coloured indicators rated}}{11}$ | `1.000` |
| `benchmark_coverage` | $\dfrac{\text{count}_t}{\text{peak count}}$ (peak = `628` in FY2021) | `0.855` |
| `vintage` | Industry: audited `1.0`, provisional `0.6` · *V2 fix (ADR 0002):* $\min(\text{bench}, \text{user})$ with `user_unaudited = 0.7` | `1.000` |
| `dispersion_source` | `industry_history = 0.6` · `peer_pool = 1.0` | `0.600` |
| `reference_class_fit` | $\min(1,\; 0.5 \cdot \text{size} + 0.5) \times \text{segment}$ *(below)* | `0.834` |
| `robustness` | Mean of `modal_prob` across rated indicators | `0.977` |
| **Overall $C$** | Geometric mean of the 6 above | **`0.865` (High)** |

### Reference-Class Fit (Comparability) **[Default / Calibrate — Heuristic H4]**
The CMIE industry aggregate is size-weighted and large-firm-heavy (mean firm sales in FY2025 = `5,255,404.1 / 537 = ₹9,786.6 mn`). A tiny niche firm is a poor match to it:
$$\text{size} = \max\!\left(0,\;\; 1 - \frac{\left|\log_{10}(\text{sales}_c / \text{mean\_sales}_i)\right|}{3}\right)$$
- `segment`: `1.0` for `mixed` or `formulations_domestic`; `0.85` for other declared segments (`formulations_export`, `api`, `cdmo_cro`, `biologics`); `0.8` if undeclared.
- *Example (`DemoPharma`):* sales `₹12,600 mn` vs mean `₹9,786.6 mn` → `|log10(1.2875)| / 3 = 0.0366` → `size = 0.9634` → `(0.5×0.9634 + 0.5) × 0.85 =` **`0.834`**.

### Confidence Labels & Hard Floor **[Default / Calibrate]**
- **`High`:** $C \ge 0.80$
- **`Medium`:** $0.55 \le C < 0.80$
- **`Low`:** $C < 0.55$
- **Hard floor:** if **any** single component `< 0.30` → label is **`Insufficient evidence`** and Overall rating is withheld. *(FY2026 coverage = `0.2006 < 0.30` → withheld.)*

---

## 11. Evidence-Unlock Advisor Math (`advise`)

Given a set of user-provided fields `have_fields` and number of years `n_years`:
- Each indicator/analysis has `(required_fields, min_years)`.
- Estimated completeness uses the same formula as `data_completeness`:
  $$0.5 \cdot \frac{|\text{pillars unlocked}|}{4} + 0.5 \cdot \frac{|\text{coloured indicators unlocked}|}{11}$$
- **Next best field score:** For every locked indicator whose year requirement is already met, add $1 / |\text{missing fields}|$ to each missing field. The highest-scoring field unlocks the most value per unit of effort.

**Verified progression (3 years of data):**
- **Tier 0 (`sales, pat, total_assets, net_worth`):** completeness **`0.56`** (3 pillars; overall capped & partial).
- **Add just `pbt` + `finance_cost`:** unlocks `strength`, `icr`, and 5-factor DuPont → completeness jumps to **`0.73`**.
- **Full Tier 0 + Tier 1:** completeness **`0.95`**.
- **Add Tier 2 (`cfo`, etc.):** completeness **`1.00`**.

---

## 12. Benchmark Provider Ladder (`L0–L3`)

| Level | Provider | Center $B$ | Dispersion $\sigma$ | $\kappa$ | Extra Rules |
|---|---|---|---|---:|---|
| **L0** | `industry_aggregate` | Raw sum ratios ($\Sigma\text{PAT}/\Sigma\text{NW}$) | — | — | Never average company ratios |
| **L1** | `industry_history` | — | `1.4826 × MAD` over audited years (`>= 5`) | `1.0` | `+ rel_floor 0.10 × \|B\|` |
| **L2** | `curated_peer_pool` *(flagged)* | Peer median (winsorised 5/95 on peer rows only; never alter user values) | `1.4826 × MAD` of peers | `0.5` | `n >= 15` full peer rating · `5–14` band w/ warning · `< 5` fallback to L0/L1 |
| **L3** | `community_pool` *(flagged, off)* | Cell-level ratio-band statistics | Cell dispersion | — | `k >= 10` distinct contributors + complementary suppression |

When a stronger benchmark activates, the **continuity report** records how many ratings flipped colour, by which indicator, and how confidence changed.

---

## 13. Industry Context, Integrity Gates & Regime Breaks

### Hard Accounting Identity Gates (Run on Every CMIE Ingest) **[Exact]**
1. $\text{PAT} = \text{Income} + \Delta\text{stock} - \text{Total Expenses}$ (residual `<= 0.1 ₹ mn`, all years).
2. $\text{Total Assets} = \text{Total Liabilities}$ (exact, all years).
3. $\text{Sales} = \text{Industrial Sales} + \text{Non-financial-services Income}$ (exact).
4. $\text{PBT} - \text{Direct Taxes} = \text{PAT}$ (max residual `0.31%` of sales — exceptionals).
5. 3-factor and 5-factor DuPont reproduce ROE to `1e-14`.
6. Engine ROE (`auto` basis) matches CMIE published ROE within **`<= 0.11 pp`** (FY2018–FY2025).

### Structural Regime Breaks (Annotate, Never "Correct")
- **FY2018 (GST rollout):** Excise drops to 0; indirect taxes line shrinks sharply (reporting shift, not an operating gain).
- **FY2020 (2019 corporate tax cut):** Effective tax rate drops `26.3% → 20.2%`.
- **FY2021 (COVID-19):** Demand/margin surge.
- **FY2023 trough:** Sector margin dip.
- **Treasury drift:** Investments + cash rose to `~32%` of total assets by FY2025, depressing asset turnover (`~0.55–0.58`).

---

## 14. Summary: Exact vs Calibratable & Phase 3 Boundary

| Category | Items |
|---|---|
| **[Exact] math & accounting** | Unit multipliers, basis policy rule, all canonical ratios, `AT × PM × EM = ROE`, log-mean $L(a,b)$, LMDI, relative DuPont, two-level attribution, bounded HHI, `1.4826 × MAD`, geometric mean, distance-to-Green, CMIE identity gates |
| **[Default / Calibrate] in YAML** | `κ (1.0 / 0.5)`, `ρ (0.10)`, abs floors, critical floors (`1.5×`, `1.0`), pillar cuts (`±0.5`), leverage gate (`1.5×`), `λ (1.0)`, confidence cuts (`0.80 / 0.55 / 0.30`), `dispersion_source (0.6)`, `reference_class_fit` weights, WACC band (`10–13%`), peer thresholds (`15 / 5`), L3 anonymity `k (10)` |
| **Out of scope (Phase 3 simulator)** | Unit pricing/demand softmax, R&D stock accumulation, supplier/macro Markov shocks (like frozen `version1/`), PEST/non-market strategy, causal claims, forecasting. Phase 3 will emit **this same canonical statement schema** so Version 2's rating engine can evaluate simulated firms unchanged. |
