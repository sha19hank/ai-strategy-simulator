"""Hypothesis property tests for V2 engine invariants."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from hypothesis import given, settings
from hypothesis import strategies as st

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from version2 import engine as E  # noqa: E402

KIT_DIR = Path(__file__).resolve().parents[2] / "reference_kit"
IND = pd.read_csv(KIT_DIR / "industry_inputs.csv", index_col="fy")
DEMO = E.to_rs_million(
    pd.read_csv(KIT_DIR / "sample_company_DemoPharma.csv").set_index("fy"), "inr_million"
)

_pos = st.floats(min_value=1.0, max_value=1e6, allow_nan=False, allow_infinity=False)
_ratio = st.floats(min_value=0.05, max_value=50.0, allow_nan=False, allow_infinity=False)


@settings(max_examples=80, deadline=None)
@given(sales=_pos, pat=_pos, assets=_pos, nw=_pos)
def test_dupont_identity_holds(sales: float, pat: float, assets: float, nw: float) -> None:
    df = pd.DataFrame(
        {"sales": [sales], "pat": [pat], "total_assets": [assets], "net_worth": [nw]},
        index=[2025],
    )
    m = E.compute_metrics(df, basis="closing")
    assert E.roe_identity_error(m) < 1e-8 * max(1.0, abs(float(m.loc[2025, "roe"])))


@settings(max_examples=80, deadline=None)
@given(at0=_ratio, pm0=_ratio, em0=_ratio, at1=_ratio, pm1=_ratio, em1=_ratio)
def test_lmdi_exact_additivity(
    at0: float, pm0: float, em0: float, at1: float, pm1: float, em1: float
) -> None:
    m0 = {"at": at0, "pm": pm0, "em": em0, "roe": at0 * pm0 * em0}
    m1 = {"at": at1, "pm": pm1, "em": em1, "roe": at1 * pm1 * em1}
    r = E.lmdi(m0, m1)
    assert abs((r["at"] + r["pm"] + r["em"]) - r["total"]) <= 1e-8 * max(1.0, abs(r["total"]))


@settings(max_examples=60, deadline=None)
@given(
    at_c0=_ratio,
    pm_c0=_ratio,
    em_c0=_ratio,
    at_c1=_ratio,
    pm_c1=_ratio,
    em_c1=_ratio,
    at_i0=_ratio,
    pm_i0=_ratio,
    em_i0=_ratio,
    at_i1=_ratio,
    pm_i1=_ratio,
    em_i1=_ratio,
)
def test_two_level_attribution_additivity(
    at_c0: float,
    pm_c0: float,
    em_c0: float,
    at_c1: float,
    pm_c1: float,
    em_c1: float,
    at_i0: float,
    pm_i0: float,
    em_i0: float,
    at_i1: float,
    pm_i1: float,
    em_i1: float,
) -> None:
    mc = pd.DataFrame(
        {
            "at": [at_c0, at_c1],
            "pm": [pm_c0, pm_c1],
            "em": [em_c0, em_c1],
            "roe": [at_c0 * pm_c0 * em_c0, at_c1 * pm_c1 * em_c1],
        },
        index=[2021, 2025],
    )
    mi = pd.DataFrame(
        {
            "at": [at_i0, at_i1],
            "pm": [pm_i0, pm_i1],
            "em": [em_i0, em_i1],
            "roe": [at_i0 * pm_i0 * em_i0, at_i1 * pm_i1 * em_i1],
        },
        index=[2021, 2025],
    )
    t = E.two_level_attribution(mc, mi, 2021, 2025)
    droe = float(mc.loc[2025, "roe"] - mc.loc[2021, "roe"])
    tol = 1e-7 * max(1.0, abs(droe))
    assert abs(float(t.loc["sum", "total_pp"]) - droe) <= tol
    assert abs(
        float(t.loc["sum", "industry_pp"])
        + float(t.loc["sum", "specific_pp"])
        - float(t.loc["sum", "total_pp"])
    ) <= tol


@given(unit=st.sampled_from(["inr_million", "inr_crore", "inr_lakh", "inr_thousand", "inr"]))
def test_unit_conversion_invariance(unit: str) -> None:
    factor = E.UNIT_TO_RS_MN[unit]
    assert factor is not None
    scaled = DEMO.copy()
    for col in E.MONEY_FIELDS:
        if col in scaled.columns:
            scaled[col] = scaled[col] / factor
    restored = E.to_rs_million(scaled, unit)
    m_orig = E.compute_metrics(DEMO, basis="auto")
    m_rest = E.compute_metrics(restored, basis="auto")
    for col in ("roe", "pm", "at", "em", "op_margin", "de", "icr", "current_ratio", "cfo_pat"):
        assert np.allclose(m_orig[col], m_rest[col], rtol=1e-9, atol=1e-9, equal_nan=True)


@settings(max_examples=50, deadline=None)
@given(
    shares=st.lists(
        st.floats(min_value=0.0, max_value=10.0, allow_nan=False, allow_infinity=False),
        min_size=1,
        max_size=10,
    )
)
def test_bounded_hhi_valid_bounds(shares: list[float]) -> None:
    res = E.bounded_hhi(shares)
    assert 0.0 <= res["hhi_lower"] <= res["hhi_upper"] <= 10000.0


def test_rating_strict_json_and_determinism() -> None:
    a = E.rate_company(DEMO, IND, 2025, segment="formulations_domestic")
    b = E.rate_company(DEMO, IND, 2025, segment="formulations_domestic")
    assert json.dumps(a, allow_nan=False, sort_keys=True) == json.dumps(
        b, allow_nan=False, sort_keys=True
    )
