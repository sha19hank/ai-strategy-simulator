# AI Strategy Simulator

**Transparent benchmark intelligence for corporate strategy — grounded in real Indian pharmaceutical financials.**

![Version 1](https://img.shields.io/badge/Version_1-Frozen-64748b?style=flat-square)
![Version 2](https://img.shields.io/badge/Version_2-Live-1d4ed8?style=flat-square)
![Backend](https://img.shields.io/badge/API-FastAPI_·_Python-0f766e?style=flat-square)
![Frontend](https://img.shields.io/badge/Web-Next.js_15_·_ECharts-141c2b?style=flat-square)

---

## Status at a Glance

- **Version 1 — Frozen:** Multi-agent reinforcement learning simulation of a 3-firm oligopoly (`version1/`), preserved as-is for reproducibility.
- **Version 2 — Live:** Indian pharmaceutical industry intelligence and Bring-Your-Own-Company benchmarking platform (`version2/`).

---

## What Version 2 Is (and Why It Exists)

Most financial tools either hand you a raw ratio table with no context, or hide a score inside a black-box rating. **AI Strategy Simulator V2** takes a different approach:

- **Real, audited industry benchmarks:** Every sector ratio is computed directly from raw CMIE corporate-sector totals (*formula parity* — never naive averages of firm ratios). Incomplete years like FY2026 are clearly flagged provisional and locked out of ratings.
- **Fair signals, not noisy cutoffs:** Instead of flipping a rating on a 0.1% difference, every metric is graded **Green / Yellow / Red** against a statistically grounded tolerance band (`±τ`) built from historical volatility and practical floors.
- **Safety gates you can actually see:** High leverage that inflates ROE, negative equity, sustained operating cash burn, and double-negative `CFO / PAT` ratios are explicitly caught and explained — never silently averaged away.
- **Full transparency & zero LLM guesswork:** Every pillar card, indicator row, confidence score, and Two-Level `ΔROE` attribution opens live math showing *why* a rating landed where it did.
- **Privacy by default:** Uploaded financial statements stay strictly in ephemeral RAM for 60 minutes (zero database/disk writes, zero sensitive logging). Saving encrypted workspaces or contributing to future anonymous peer pools requires explicit opt-in.

---

## Who It Is For

| Audience | How they use V2 |
|---|---|
| **Founders, CFOs & Strategy Teams** | Upload a company's CSV/Excel financials (even just 1 year of data) to benchmark profitability, cash quality, debt safety, and working capital against the Indian Pharma sector. |
| **Investors & Equity Analysts** | Separate true company execution from industry-wide tailwinds using Two-Level `ΔROE` attribution, leverage-gate warnings, and print-ready PDF/CSV reports. |
| **Researchers & Economists** | Explore a decade of audited pharma ratios (FY2017–FY2026), macro regime-break timelines, robustness checks, and reproducible SHA-256 rule specifications. |
| **Students & Learners** | Try 5 instant preloaded sample companies with zero upload, drag the interactive Tolerance Band Simulator, and click any chart or metric for plain-English formulas. |

---

## What You Can Explore

| Page | What it does |
|---|---|
| **Landing (`/`)** | Project vision, curved radial hub navigation, 3-step workflow overview, 4-pillar preview, and feedback form. |
| **Overview (`/overview`)** | Executive Indian Pharma snapshot: click-to-flip KPI cards, LMDI bridge, HHI concentration bounds, regime-break timeline, and provenance drawer. |
| **Research (`/research`)** | Interactive decade trend explorer across 13 ratios with zoom slider, event markers, and hover-explained table columns (`Value`, `Basis`, `Status`, `Coverage`). |
| **Benchmarks (`/benchmarks`)** | Live industry centers, volatility (`σ`), floors, and tolerance bands (`τ`) with hover formulas for every metric and header. |
| **Methods (`/methods`)** | Step-by-step rating rules, interactive live **Tolerance Band Simulator**, safety gates, **Confidence Score** primer, and collapsible YAML checksums. |
| **Coverage (`/coverage`)** | Annual reporting firm counts (`FY2026` provisional lock) and the cumulative `T0–T3` upload layers (`minimum.csv` → `full.csv`). |
| **Peers (`/peers`)** | Plain-English guide to comparison zoom levels (`L0–L3`), 6 clickable pharma segments, and future anonymity safeguards (`k ≥ 10`). |
| **Data Lab (`/data-lab`)** | Hardened `.csv`/`.xlsx` upload, browser header-only dry-run, Excel paste, auto-transpose for flipped sheets, unit hints, metadata auto-fill, and single-year startup guidance. |
| **Company Rating (`/rate`)** | 5 instant sample companies (`DemoPharma`, `DebtFreeBiotech`, `HighLeverageMaker`, `LossBurnAPI`, `Tier0Startup`), dynamic color-shaded hero & pillar cards, monochrome rule trace, Company vs Industry chart, hoverable breakdown table, live `τ` & pillar math drawers, dynamic focus pointers, and CSV / PDF exports. |
| **Profile & Account (`/account`)** | Optional local sign-in/sign-up, customizable profile (avatar, banner, bio, company), encrypted saved workspaces, OFF-by-default peer-review opt-in with separate validated upload, JSON export, hard delete, and device-local defaults. |

---

## How to Use Version 2

### 1. Install Dependencies
One root `requirements.txt` covers Python packages for both Version 1 and Version 2:

```powershell
python -m pip install -r requirements.txt
npm --prefix version2/web install
```

### 2. Build the Local CMIE Benchmark Snapshot *(required once)*
Raw licensed CMIE workbooks live in `version2/cmie raw datasets/` (gitignored — never committed). Build the verified Parquet snapshot:

```powershell
python -m version2.ingest.build
```

All 6 accounting identity checks must pass before the snapshot is published.

### 3. *(Optional)* Start PostgreSQL 16 for Saved Workspaces
Skip this if you only want industry exploration, Data Lab checks, and Ephemeral company ratings:

```powershell
docker compose -f version2/docker-compose.yml --profile hosted up -d
```

### 4. Launch Backend & Frontend (2 terminals from repo root)

```powershell
# Terminal 1 — FastAPI backend (http://127.0.0.1:8000)
python -m uvicorn version2.api.main:app --reload --port 8000

# Terminal 2 — Next.js frontend (http://localhost:3000)
npm --prefix version2/web run dev
```

Open **`http://localhost:3000`** — API interactive docs are at **`http://127.0.0.1:8000/docs`**.

### 5. First-Time Walkthrough
1. Start at **`/overview`** and **`/research`** to understand the Indian Pharma baseline.
2. Visit **`/rate`** and click any of the **5 instant sample companies** (no upload needed) to explore live ratings, pillar math, charts, and PDF/CSV reports.
3. Visit **`/data-lab`** to download `minimum.csv` (`T0`, 4 core fields) or `full.csv` (`T0–T3`, full statement pack), upload your own file (or paste directly from Excel), validate, and rate privately.
4. *(Optional)* Open **`/account`** via the top-right profile icon to customize your profile, save encrypted ratings (with PostgreSQL running), or validate a dataset for peer review.

### Verification Commands

```powershell
python -m pytest -q version2/tests
python -m ruff check --config version2/pyproject.toml version2/engine version2/ingest version2/benchmarks version2/api version2/tests
python -m mypy --config-file version2/pyproject.toml version2/engine version2/ingest version2/benchmarks version2/api
npm --prefix version2/web run typecheck
npm --prefix version2/web run build
```

*(Stop `next dev` before running `next build`, as both share `version2/web/.next`.)*

---

## Documentation Guide

### Version 2 — Economics, Rules & Architecture
| Document | Read this to understand… |
|---|---|
| [version2/docs/ECONOMICS.md](version2/docs/ECONOMICS.md) | **All formulas & math** — financial ratios, `average` vs `closing` basis, `±τ` tolerance bands, DuPont & LMDI attribution, safety gates, and worked examples. |
| [version2/docs/methodology.md](version2/docs/methodology.md) | **How ratings work in practice** — pillar aggregation, single-year companies, Confidence vs business quality, privacy guarantees, and known limitations. |
| [version2/docs/validation_prereg.md](version2/docs/validation_prereg.md) | **Validation & robustness** — pre-registered hypotheses (`H1–H5`), calibratable YAML defaults, exact mathematical invariants, and automated test coverage. |
| [version2/docs/RELEASE_CHECKLIST.md](version2/docs/RELEASE_CHECKLIST.md) | **Going live** — production Auth/KMS swap, PostgreSQL RLS setup, CMIE licensing display mode, DPDP review, and full acceptance walkthrough. |
| [version2/README.md](version2/README.md) | **Developer reference** — Version 2 setup, offline Docker profile, and verification commands. |
| [ADR 0001](version2/docs/adr/0001-saas-adapters-and-privacy-boundary.md) | Upfront SaaS privacy boundary, RLS, and pluggable Auth/KMS adapter design. |
| [ADR 0002](version2/docs/adr/0002-reference-engine-fixes.md) | Edge-case fixes over the verbatim golden reference engine (double-negative `CFO/PAT`, debt-free `ICR`, user vintage, YAML specs). |
| [version2/AGENTS.md](version2/AGENTS.md) | Guardrails & repository conventions for contributors and coding agents. |

### Version 1 — Frozen Simulation Archive
| Document | Read this to understand… |
|---|---|
| [version1/docs/overview.md](version1/docs/overview.md) | Overview of the frozen 3-firm MARL oligopoly simulator. |
| [version1/docs/ECONOMICS.md](version1/docs/ECONOMICS.md) | Economic model specification for Version 1. |
| [version1/docs/experiment_guide.md](version1/docs/experiment_guide.md) | How to run training, tournaments, and analysis scripts. |
| [version1/docs/architecture.md](version1/docs/architecture.md) | Version 1 code layout and environment details. |

---

## Repository Layout

```text
ai-strategy-simulator/
├── version1/                    # Frozen 3-firm MARL oligopoly simulator + Streamlit dashboard
├── version2/
│   ├── engine/                  # Pure Python math, validation, rating, attribution & insights
│   ├── ingest/                  # CMIE workbook parser, identity gates & Parquet snapshot builder
│   ├── benchmarks/              # Benchmark resolution (L0–L3) & anonymity suppression
│   ├── api/                     # FastAPI backend, hardened uploads, CSV/PDF reports & privacy/RLS
│   ├── web/                     # Next.js 15 + React 19 + Tailwind v4 + Apache ECharts frontend
│   ├── specs/                   # YAML-configured thresholds, synonyms, peer groups & industry pack
│   ├── docs/                    # Economics, methodology, validation, release checklist & ADRs
│   ├── tests/                   # Unit, ingest, API, privacy/RLS, validation & report tests
│   ├── reference_kit/           # Verbatim golden reference specification (do not edit)
│   ├── cmie raw datasets/       # Raw licensed CMIE files (gitignored)
│   ├── data/derived/            # Published Parquet snapshots (gitignored)
│   └── docker-compose.yml       # PostgreSQL 16 (hosted) & offline no-egress (local) profiles
├── .github/workflows/v2-ci.yml  # Automated CI (tests, lint, typecheck, Postgres RLS)
├── requirements.txt             # Unified Python dependencies (V1 + V2)
└── README.md
```

---

## Version 1 Quick Run *(Frozen)*

```powershell
python version1/run_experiment.py --timesteps 500000 --seed 123
streamlit run version1/dashboard/app.py
```

---

## Disclaimer

All outputs from AI Strategy Simulator Version 2 are **statistical benchmark signals** comparing financial ratios against an industry aggregate (or future peer pool). They are **not** credit ratings, audit opinions, valuations, or investment advice. Raw licensed CMIE datasets are excluded from this repository and are never exposed in public `derived_only` display mode.
