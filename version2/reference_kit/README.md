# Reference kit v0.2.0 (AI Strategy Simulator, Phase 2)

An executable specification of the blueprint's maths. Not the product. Requires Python 3.10+, pandas, numpy, pytest.

    python -m pytest -q                      # 15 tests must pass, unchanged, in any re-implementation
    python reference_engine.py industry_inputs.csv sample_company_DemoPharma.csv 2025 formulations_export

Rules
- Money in Rs. million internally; `fy` = year in which the fiscal year ends.
- `industry_inputs.csv` is derived from CMIE data (licensed): keep private until the licence question is answered.
- `cmie_published_reference.csv` is for validation only; never use it as a benchmark input.
- `sample_company_DemoPharma.csv` is fictional.
- Thresholds live in `rating_spec_0.2.0.yaml` (the engine mirrors them in `SPEC`; a production build must read the YAML).

Not implemented here (the product must): peer-pool providers, percentile estimation, continuity report, k-anonymity,
encryption/tenancy, synonym mapper, insight-object rules, reports, UI.
