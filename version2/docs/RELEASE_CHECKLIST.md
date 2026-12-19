# Version 2 — Indian Pharma Industry Intelligence & BYO-Company Rating

> **Version 1 (`version1/`) is frozen** at commit `559b954`. All Phase 2 code lives inside `version2/`.

## Quickstart (Local Development)

### 1. Install dependencies (one root file covers V1 dashboard + V2)
```powershell
python -m pip install -r requirements.txt
npm --prefix version2/web install
```

### 2. Build the verified CMIE Parquet snapshot (gitignored)
Requires licensed CMIE workbooks in `version2/cmie raw datasets/`:
```powershell
python -m version2.ingest.build
```
All 6 §8.4 accounting identity gates must pass before `version2/data/derived/pharma_in/latest.json` updates.

### 3. (Optional) Start PostgreSQL 16 for saved encrypted workspaces (`/account`)
```powershell
docker compose -f version2/docker-compose.yml --profile hosted up -d
```
*(Binds to `127.0.0.1:5433`. Read-only industry pages and Ephemeral rating mode work even without Postgres!)*

### 4. Run Backend + Frontend (2 terminals from repo root)
```powershell
# Terminal 1 — FastAPI (default derived_only; set $env:CMIE_DISPLAY_MODE="full" locally if needed)
python -m uvicorn version2.api.main:app --reload --port 8000

# Terminal 2 — Next.js 15 + Apache ECharts
npm --prefix version2/web run dev
```
Open **`http://localhost:3000`** (API docs at **`http://127.0.0.1:8000/docs`**).

### 5. Offline No-Egress Engine Check
```powershell
docker compose -f version2/docker-compose.yml --profile local run --rm engine-local
```

## Verification Suite
```powershell
python -m pytest -q -p no:cacheprovider version2/tests
python -m ruff check --config version2/pyproject.toml version2/engine version2/ingest version2/benchmarks version2/api version2/tests
python -m mypy --config-file version2/pyproject.toml version2/engine version2/ingest version2/benchmarks version2/api
npm --prefix version2/web run typecheck
npm --prefix version2/web run build
```

## Key Docs
- [ECONOMICS.md](docs/ECONOMICS.md) — complete formulas & worked examples
- [methodology.md](docs/methodology.md) — user-facing methodology & limitations
- [validation_prereg.md](docs/validation_prereg.md) — hypotheses `H1–H5` & exact invariants
- [RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) — pre-production go-live checklist
- [ADR 0001](docs/adr/0001-saas-adapters-and-privacy-boundary.md) & [ADR 0002](docs/adr/0002-reference-engine-fixes.md)
