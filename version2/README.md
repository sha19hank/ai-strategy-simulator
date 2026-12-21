# Version 2 — Indian Pharma Industry Intelligence & BYO-Company Rating

> **Version 1 (`version1/`) is frozen** at commit `559b954`. All Phase 2 code lives inside `version2/`.  
> **Disclaimer:** Every output is a statistical **benchmark signal**, not a credit rating, audit opinion, valuation, or investment advice.

## Quickstart (Local Development)

### 1. Install dependencies (one unified root file covers V1 + V2)
```powershell
python -m pip install -r requirements.txt
npm --prefix version2/web install
```

### 2. Build the verified CMIE Parquet snapshot *(gitignored)*
Requires licensed CMIE workbooks in `version2/cmie raw datasets/`:
```powershell
python -m version2.ingest.build
```
All 6 §8.4 accounting identity gates must pass before `version2/data/derived/pharma_in/latest.json` updates (`FY2026` is locked provisional).

### 3. *(Optional)* Start PostgreSQL 16 for saved encrypted workspaces (`/account`)
```powershell
docker compose -f version2/docker-compose.yml --profile hosted up -d
```
Binds to `127.0.0.1:5433`. Read-only industry pages, Data Lab validation, peer-review CSV checks, and Ephemeral company ratings all work even without Docker running.

### 4. Run Backend + Frontend (2 terminals from repo root)
```powershell
# Terminal 1 — FastAPI (default derived_only; set $env:CMIE_DISPLAY_MODE="full" locally if needed)
python -m uvicorn version2.api.main:app --reload --port 8000

# Terminal 2 — Next.js 15 + Apache ECharts
npm --prefix version2/web run dev
```
Open **`http://localhost:3000`** (API docs at **`http://127.0.0.1:8000/docs`**).

*(Tip: avoid running `next build` while `next dev` is running — both share `version2/web/.next`.)*

### 5. Offline No-Egress Engine Check
```powershell
docker compose -f version2/docker-compose.yml --profile local run --rm engine-local
```

---

## Frontend Pages (`version2/web/src/app/`)

Navigation uses the centered floating frosted-glass top bar (`Industries`, `How?`, `About`), top-right Profile dropdown (`#profile`, `#privacy`, `#settings`), and the curved left-corner radial hub menu (`CurvedHubNav`, Overview → Rating):

| Route | Purpose |
|---|---|
| `/` | Landing page: hero + interactive constellation canvas, 3 balanced step cards, 4-pillar preview, and blue Feedback & Review card (`mailto:`) |
| `/overview` | Executive Indian Pharma overview: flip KPI cards, LMDI bridge, HHI bounds, regime-break timeline, and provenance drawer |
| `/research` | Multi-year interactive trend explorer across 13 metrics with zoom slider, staggered event labels, and hover-explained data table (`Value`, `Basis`, `Status`, `Coverage`) |
| `/benchmarks` | FY benchmark & tolerance table with lowercase `σ (MAD)` / `Tolerance (τ)`, hover-explained headers & indicator formulas, highlighted 4-pillar chips, and `rd_sales`/`roa` explanation |
| `/methods` | Balanced 3-step signal rule, direction-aware live Tolerance Band Simulator, color-coded safety gates, full Confidence Score (`c₁–c₆`) primer, and collapsible SHA-256 checksums |
| `/coverage` | Sample coverage ribbon (`FY2026` provisional lock) and cumulative `T0–T3` data layer cards (`minimum.csv` vs `full.csv`) |
| `/peers` | Jargon-free preview of comparison zoom levels (`L0–L3`), 6 clickable pharma segment cards with detail drawer, and fairness/privacy rules (`k ≥ 10`) |
| `/data-lab` | Hardened `.csv`/`.xlsx` upload, browser header-only dry-run, paste from Excel, transposed-table flip, unit hints, metadata auto-fill, single-year startup guidance, and inline missing-field recovery |
| `/rate` | 5 instant sample archetypes (`DemoPharma`, `DebtFreeBiotech`, `HighLeverageMaker`, `LossBurnAPI`, `Tier0Startup`), dynamic color-shaded hero & 4 pillar cards, monochrome `Why Overall = __?` rule trace, Company vs Industry trend chart, hoverable breakdown table with units & `↓`/`↑` Δ to Green, fixed Confidence & ΔROE charts, clickable Pillar/τ drawers, dynamic Priority Focus pointers, and CSV / print-ready PDF exports |
| `/account` | `#profile` (local Log in / Sign up, artistic blue default banner with custom upload, avatar, bio, company, role, location), `#saved` (encrypted Postgres workspaces), `#privacy` (private default, OFF-by-default `L3` opt-in toggle, separate validated peer-review upload, export/hard delete), `#settings` (`Edit profile` subsection, device-local Data Lab defaults, theme/language placeholders, logout) |

---

## Verification Suite
```powershell
python -m pytest -q version2/tests
python -m ruff check --config version2/pyproject.toml version2/engine version2/ingest version2/benchmarks version2/api version2/tests
python -m mypy --config-file version2/pyproject.toml version2/engine version2/ingest version2/benchmarks version2/api
npm --prefix version2/web run typecheck
npm --prefix version2/web run build
```
*(Run `version2/reference_kit` golden tests from inside `version2/reference_kit/`.)*

## Key Docs
- [ECONOMICS.md](docs/ECONOMICS.md) — complete formulas & worked examples
- [methodology.md](docs/methodology.md) — user-facing methodology, safety gates & limitations
- [validation_prereg.md](docs/validation_prereg.md) — hypotheses `H1–H5` & exact invariants
- [RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) — pre-production go-live checklist
- [ADR 0001](docs/adr/0001-saas-adapters-and-privacy-boundary.md) & [ADR 0002](docs/adr/0002-reference-engine-fixes.md)
- [AGENTS.md](AGENTS.md) — contributor / coding-agent rules
