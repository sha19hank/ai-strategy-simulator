# AI Strategy Simulator

Repository for the **AI Strategy Simulator** project:
- **`version1/`** *(Phase 1 — frozen foundation)*: Multi-agent RL (PettingZoo + SB3 PPO) economic simulation of a 3-firm oligopoly, with reproducible training, tournament evaluation, tests, docs, models, results, and Streamlit dashboard.
- **`version2/`** *(Phase 2 / Version 2 — data staged)*: Contains the raw Indian pharmaceuticals CMIE Industry Outlook datasets under `version2/cmie raw datasets/` (gitignored). Empty legacy placeholder files have been removed.

## Quick start (Version 1 — preserved)

From repo root:

```bash
pip install -r requirements-dev.txt
python version1/run_experiment.py --timesteps 500000 --seed 123
streamlit run version1/dashboard/app.py
```

## Example outputs (Version 1)

Running `version1/run_experiment.py` creates:

```
version1/results/
  run_YYYYMMDD_HHMMSS/
    models/
      model_v1_firm_0.zip
      model_v1_firm_1.zip
      model_v1_firm_2.zip
    tournament_results.csv
    metadata.json
```

## Repository structure

```
ai-strategy-simulator/
├── version1/                     # Complete Phase 1 / Version 1 MARL simulator (frozen)
│   ├── train.py                  # canonical reproducible training
│   ├── run_experiment.py         # train -> evaluate -> save results
│   ├── analyze_tournament.py     # summary CLI analysis of tournament CSV
│   ├── verify_deployment.sh      # deployment checklist script
│   ├── DEVELOPMENT_LOG.md        # historical build log
│   ├── env/                      # MarketEnvMultiV1 + SB3 wrapper
│   ├── agents/                   # tournament evaluator + legacy wrappers
│   ├── core/                     # older unused prototype economic helpers
│   ├── dashboard/                # Streamlit + Plotly dark neon dashboard
│   ├── docs/                     # V1 overview, architecture, economics, experiment guide
│   ├── experiments/              # legacy experiment logs & models
│   ├── models/                   # saved SB3 model bundles (.zip, gitignored)
│   ├── results/                  # timestamped experiment runs
│   └── tests/                    # V1 unit + sanity/robustness test suites
├── version2/                     # Phase 2 / Version 2 root
│   └── cmie raw datasets/        # Raw CMIE pharma datasets (gitignored)
├── .streamlit/config.toml        # Streamlit config (kept at repo root)
├── runtime.txt                   # Deployment Python version (kept at repo root)
├── requirements*.txt             # Dependency files (kept at repo root)
└── README.md
```

## Running Version 1 tests

```bash
python -m pytest -q version1/tests/test_market_env_multi_v1.py
python -m pytest -q version1/tests/test_env_sanity.py
```

## Version 1 Documentation

- Start here: `version1/docs/overview.md`
- How to run experiments: `version1/docs/experiment_guide.md`
- System layout: `version1/docs/architecture.md`
- Environment economics + constraints: `version1/docs/environment.md`
- Full model spec: `version1/docs/ECONOMICS.md`
