"""
AI Strategy Simulator - Phase 2 reference engine (v0.2.0)

PURPOSE
  A small, dependency-light (numpy + pandas) reference implementation of the
  maths in the blueprint. It is NOT the product. It exists so that the
  implementing agent has (a) executable definitions, (b) golden numbers to
  reproduce, and (c) a pure-function design to copy (no I/O, no UI, no globals).

CONVENTIONS
  * All money is Rs. million internally. Percentages are in percent points
    (14.5 means 14.5%). Ratios are plain numbers.
  * `fy` is the integer year in which the fiscal year ENDS (FY2025 = 31-Mar-2025).
  * Benchmarks are computed from raw industry aggregates with THE SAME formula
    used for the company ("formula parity"). Published CMIE ratios are used
    only as validation targets, never as benchmark inputs.
"""
from __future__ import annotations
import math
from dataclasses import dataclass, field
import numpy as np
import pandas as pd

ENGINE_VERSION = "0.2.0"
METHOD_VERSION = "rating-spec-0.2.0"

# --------------------------------------------------------------------------- units
UNIT_TO_RS_MN = {
    "inr_million": 1.0,
    "inr_crore": 10.0,       # 1 crore = 10 million
    "inr_lakh": 0.1,         # 1 lakh  = 0.1 million
    "inr_thousand": 0.001,
    "inr": 1e-6,
    "usd_million": None,     # refused: needs an explicit FX assumption
}
MONEY_FIELDS = [
    "sales", "pat", "total_assets", "net_worth", "pbt", "finance_cost", "depreciation",
    "other_income", "income_tax", "exceptional_items", "total_borrowings", "current_assets",
    "current_liabilities", "inventories", "trade_receivables", "cash_and_bank", "cfo", "capex",
    "rd_expense", "employee_cost", "raw_material_cost", "power_fuel", "selling_distribution",
    "export_revenue",
]
TIERS = {
    "T0": ["sales", "pat", "total_assets", "net_worth"],
    "T1": ["pbt", "finance_cost", "depreciation", "other_income", "income_tax", "total_borrowings",
           "current_assets", "current_liabilities", "inventories", "trade_receivables", "cash_and_bank"],
    "T2": ["cfo", "capex", "rd_expense", "employee_cost", "raw_material_cost", "power_fuel",
           "selling_distribution", "exceptional_items"],
    "T3": ["export_revenue"],
}


def to_rs_million(df: pd.DataFrame, unit: str) -> pd.DataFrame:
    f = UNIT_TO_RS_MN.get(unit)
    if f is None:
        raise ValueError(f"unit '{unit}' not supported; convert to INR first and state the unit")
    out = df.copy()
    for c in MONEY_FIELDS:
        if c in out:
            out[c] = pd.to_numeric(out[c], errors="coerce") * f
    return out


# --------------------------------------------------------------------------- validation
@dataclass
class Issue:
    level: str      # 'error' blocks analysis, 'warn' lowers confidence, 'info'
    code: str
    msg: str
    fy: int | None = None


def validate_upload(df: pd.DataFrame) -> list[Issue]:
    """df: index = fy (int), columns = canonical fields, money already in Rs. million."""
    iss: list[Issue] = []
    if df.index.has_duplicates:
        iss.append(Issue("error", "DUP_FY", "duplicate fiscal years in upload"))
    miss = [c for c in TIERS["T0"] if c not in df or df[c].isna().all()]
    if miss:
        iss.append(Issue("error", "T0_MISSING", f"minimum fields missing: {miss}"))
        return iss
    yrs = sorted(df.index)
    if any(b - a != 1 for a, b in zip(yrs, yrs[1:])):
        iss.append(Issue("warn", "GAP", "fiscal years are not consecutive; average-balance ratios disabled across gaps"))
    for fy, r in df.iterrows():
        if r["total_assets"] <= 0 or r["sales"] <= 0:
            iss.append(Issue("error", "NONPOS", "sales and total_assets must be > 0", fy))
        if r["net_worth"] > r["total_assets"] * 1.001:
            iss.append(Issue("error", "NW_GT_ASSETS", "net worth exceeds total assets", fy))
        if r["sales"] > 0 and abs(r["pat"]) > r["sales"] * 1.0 + 1e-9:
            iss.append(Issue("warn", "PAT_GT_SALES", "|PAT| exceeds sales; check units or one-off gains", fy))
        if {"pbt", "income_tax"} <= set(df.columns) and pd.notna(r.get("pbt")) and pd.notna(r.get("income_tax")):
            resid = abs(r["pbt"] - r["income_tax"] - r["pat"])
            if resid > 0.05 * max(abs(r["pat"]), 1e-9) + 0.002 * r["sales"]:
                iss.append(Issue("warn", "PBT_TAX_PAT", f"PBT - tax differs from PAT by {resid:,.1f} (minorities/exceptional?)", fy))
        if r.get("current_assets", np.nan) > r["total_assets"] * 1.001:
            iss.append(Issue("error", "CA_GT_TA", "current assets exceed total assets", fy))
    # unit-error detector: >8x jumps in assets or sales between consecutive years
    for c in ("sales", "total_assets"):
        s = df[c].sort_index()
        j = (s / s.shift(1))
        for fy, v in j.items():
            if pd.notna(v) and (v > 8 or v < 1 / 8):
                iss.append(Issue("error", "UNIT_JUMP", f"{c} changes {v:.1f}x vs previous year - likely a unit/scale error", fy))
    if df["sales"].median() < 1 or df["sales"].median() > 5e6:
        iss.append(Issue("warn", "MAGNITUDE", "median sales outside Rs. 1 mn - 5 trillion; check the unit"))
    return iss


# --------------------------------------------------------------------------- metrics
def _avg(s: pd.Series) -> pd.Series:
    return (s + s.shift(1)) / 2


def basis_policy(df: pd.DataFrame, coverage: pd.Series | None = None) -> pd.Series:
    """Per-year basis: 'average' if the previous year exists and (for industry rows) the
    sample is comparable (count ratio within 0.9-1.1); otherwise 'closing'."""
    out = {}
    ys = sorted(df.index)
    for y in ys:
        ok = (y - 1) in df.index
        if ok and coverage is not None:
            r = coverage[y] / coverage[y - 1]
            ok = 0.9 <= r <= 1.1
        out[y] = "average" if ok else "closing"
    return pd.Series(out)


def compute_metrics(df: pd.DataFrame, basis: pd.Series | str = "auto", coverage: pd.Series | None = None) -> pd.DataFrame:
    """Canonical metrics from canonical inputs. Pure function. Missing inputs -> NaN."""
    d = df.sort_index().copy()
    g = lambda c: d[c] if c in d else pd.Series(np.nan, index=d.index)
    if isinstance(basis, str):
        basis = basis_policy(d, coverage) if basis == "auto" else pd.Series(basis, index=d.index)
    A = np.where(basis == "average", _avg(g("total_assets")), g("total_assets"))
    N = np.where(basis == "average", _avg(g("net_worth")), g("net_worth"))
    A, N = pd.Series(A, index=d.index), pd.Series(N, index=d.index)
    m = pd.DataFrame(index=d.index)
    m["basis"] = basis
    m["roe"] = g("pat") / N * 100
    m["pm"] = g("pat") / g("sales") * 100                 # PAT margin
    m["at"] = g("sales") / A                              # asset turnover
    m["em"] = A / N                                       # equity multiplier
    m["roa"] = g("pat") / A * 100
    ebit = g("pbt") + g("finance_cost")
    m["ebit_margin"] = ebit / g("sales") * 100
    m["int_burden"] = g("pbt") / ebit
    m["tax_burden"] = g("pat") / g("pbt")
    core = g("pbt") + g("finance_cost") + g("depreciation") - g("other_income") - g("exceptional_items").fillna(0)
    m["op_margin"] = core / g("sales") * 100              # operating margin (excl. other income and exceptionals)
    m["de"] = g("total_borrowings") / g("net_worth")
    m["current_ratio"] = g("current_assets") / g("current_liabilities")
    m["icr"] = ebit / g("finance_cost")
    m["cfo_pat"] = g("cfo") / g("pat")
    m["rd_sales"] = g("rd_expense") / g("sales") * 100
    m["inv_days"] = g("inventories") / g("sales") * 365
    m["rec_days"] = g("trade_receivables") / g("sales") * 365
    s = g("sales")
    m["sales_growth"] = (s / s.shift(1) - 1) * 100
    if "sales_growth_lfl" in d:      # industry rows: use CMIE matched-sample YoY, never a level change across different samples
        m["sales_growth"] = d["sales_growth_lfl"]
    # edge cases (blueprint R4)
    nw, ta = g("net_worth"), g("total_assets")
    m["roe_flag"] = np.select(
        [nw <= 0, (nw > 0) & (nw / ta < 0.05), g("pat") < 0], ["not_meaningful", "unstable", "loss_making"], "ok")
    return m


def roe_identity_error(m: pd.DataFrame) -> float:
    """max |ROE - AT*PM*EM| (in pp). Must be ~1e-12 on a consistent basis."""
    rec = m["at"] * m["pm"] * m["em"]
    return float((rec - m["roe"]).abs().max())


# --------------------------------------------------------------------------- attribution
def log_mean(a: float, b: float) -> float:
    return a if abs(a - b) < 1e-12 else (a - b) / (math.log(a) - math.log(b))


def lmdi(m0: dict, m1: dict, factors=("at", "pm", "em")) -> dict:
    """Additive ROE-change attribution in pp. m* have keys roe + factors (positive values)."""
    L = log_mean(m1["roe"], m0["roe"])
    out = {f: L * math.log(m1[f] / m0[f]) for f in factors}
    out["total"] = m1["roe"] - m0["roe"]
    return out


def relative_dupont(mc: pd.Series, mi: pd.Series) -> dict:
    """ln(ROE_c/ROE_i) = sum_f ln(f_c/f_i). Returns log-gaps per factor."""
    return {f: math.log(mc[f] / mi[f]) for f in ("at", "pm", "em")} | {"roe": math.log(mc["roe"] / mi["roe"])}


def two_level_attribution(mc: pd.DataFrame, mi: pd.DataFrame, y0: int, y1: int) -> pd.DataFrame:
    """Split a company's ROE change into industry-wide and company-specific parts, per DuPont factor.
    Both frames must use the SAME basis in y0 and y1. Contributions are in pp and sum to dROE_c exactly."""
    L = log_mean(mc.loc[y1, "roe"], mc.loc[y0, "roe"])
    rows = []
    for f in ("at", "pm", "em"):
        d_ind = math.log(mi.loc[y1, f] / mi.loc[y0, f])
        d_c = math.log(mc.loc[y1, f] / mc.loc[y0, f])
        rows.append({"factor": f, "industry_pp": L * d_ind, "specific_pp": L * (d_c - d_ind), "total_pp": L * d_c})
    t = pd.DataFrame(rows).set_index("factor")
    t.loc["sum"] = t.sum()
    return t


# --------------------------------------------------------------------------- rating
@dataclass
class IndicatorSpec:
    id: str
    pillar: str
    direction: int                 # +1 higher better, -1 lower better, 0 context only
    floor: float                   # absolute tolerance floor (same unit as the metric)
    critical_floor: float | None = None   # absolute safety floor (for higher-better safety metrics)


SPEC = {
    "version": METHOD_VERSION,
    "kappa_history": 1.0,          # used when dispersion comes from the industry's own history
    "kappa_peer": 0.5,             # used when dispersion comes from a peer pool
    "min_history_years": 5,
    "min_peers": 5,
    "coverage_heuristic_lambda": 1.0,
    "pillar_thresholds": (0.5, -0.5),   # v0.1 used +/-0.33, which put 3-indicator pillars with one Green and two Yellow exactly on the edge
    "rel_floor": 0.10,             # practical-significance floor: tau >= 10% of |benchmark| (history-based dispersion only)
    "confidence": {"high": 0.80, "medium": 0.55, "hard_floor": 0.30},
    "leverage_gate_em_multiple": 1.5,
    "indicators": [
        IndicatorSpec("roe", "profitability", +1, 1.0),
        IndicatorSpec("pm", "profitability", +1, 1.0),
        IndicatorSpec("op_margin", "profitability", +1, 1.0),
        IndicatorSpec("sales_growth", "growth", +1, 2.0),
        IndicatorSpec("de", "strength", -1, 0.05),
        IndicatorSpec("icr", "strength", +1, 1.0, critical_floor=1.5),
        IndicatorSpec("current_ratio", "strength", +1, 0.10, critical_floor=1.0),
        IndicatorSpec("at", "efficiency", +1, 0.03),
        IndicatorSpec("cfo_pat", "efficiency", +1, 0.10),
        IndicatorSpec("inv_days", "efficiency", -1, 5.0),
        IndicatorSpec("rec_days", "efficiency", -1, 5.0),
        IndicatorSpec("rd_sales", "innovation", 0, 0.5),
    ],
}
COLOUR_SCORE = {"Green": 1, "Yellow": 0, "Red": -1}


def robust_sigma(history: pd.Series) -> float:
    h = history.dropna().values
    return 1.4826 * float(np.median(np.abs(h - np.median(h)))) if len(h) else float("nan")


def classify(gap: float, tau: float) -> str:
    return "Green" if gap > tau else ("Red" if gap < -tau else "Yellow")


def rate_indicator(x: float, bench: float, spec: IndicatorSpec, sigma: float, coverage: float,
                   dispersion_source: str = "industry_history", n_mc: int = 4000, seed: int = 7) -> dict:
    kappa = SPEC["kappa_history"] if dispersion_source == "industry_history" else SPEC["kappa_peer"]
    rel = SPEC["rel_floor"] * abs(bench) if dispersion_source == "industry_history" else 0.0
    tau = max(kappa * sigma, spec.floor, rel)
    d = spec.direction
    if d == 0:   # context-only indicator: shown with its benchmark, never coloured
        return {"value": x, "benchmark": bench, "gap": x - bench, "tau": tau, "colour": "n/a", "probs": {}, "modal_prob": 1.0,
                "dispersion_source": dispersion_source, "x_to_green": 0.0}
    gap = d * (x - bench)
    colour = classify(gap, tau)
    rng = np.random.default_rng(seed)
    # Monte-Carlo over: tolerance multiplier and coverage-inflated benchmark noise (heuristic H1)
    k = rng.uniform(0.5, 1.5, n_mc)
    sd_b = SPEC["coverage_heuristic_lambda"] * sigma * (1 - min(coverage, 1.0))
    b = bench + rng.normal(0, sd_b, n_mc)
    taus = np.maximum(np.maximum(kappa * k * sigma, spec.floor), rel)
    gaps = d * (x - b)
    cols = np.where(gaps > taus, 1, np.where(gaps < -taus, -1, 0))
    probs = {"Green": float((cols == 1).mean()), "Yellow": float((cols == 0).mean()), "Red": float((cols == -1).mean())}
    # distance to Green: how much x would have to move (same unit) to reach the Green boundary
    to_green = max(0.0, tau - gap) * d if colour != "Green" else 0.0
    out = {"value": x, "benchmark": bench, "gap": gap, "tau": tau, "colour": colour, "probs": probs,
           "modal_prob": max(probs.values()), "dispersion_source": dispersion_source, "x_to_green": to_green}
    if spec.critical_floor is not None and d == +1 and x < spec.critical_floor:
        out["critical_breach"] = True
    return out


def comparability(company_sales: float, industry_mean_firm_sales: float, declared_segment: str | None = None) -> float:
    """Reference-class fit in [0,1] (heuristic H5, to be calibrated):
    size term: 1 at equal size, falling linearly to 0 at 3 orders of magnitude apart;
    segment term: 1.0 if segment declared as 'mixed' or 'formulations_domestic'; 0.85 if declared other; 0.8 if undeclared."""
    size = max(0.0, 1 - abs(math.log10(company_sales / industry_mean_firm_sales)) / 3)
    seg = 0.8 if declared_segment is None else (1.0 if declared_segment in ("mixed", "formulations_domestic") else 0.85)
    return float(min(1.0, size * 0.5 + 0.5) * seg)   # size matters, but never zeroes the score alone


def confidence(components: dict) -> tuple[float, str]:
    vals = [max(1e-6, min(1.0, v)) for v in components.values()]
    c = float(np.exp(np.mean(np.log(vals))))
    lab = "High" if c >= SPEC["confidence"]["high"] else ("Medium" if c >= SPEC["confidence"]["medium"] else "Low")
    if min(vals) < SPEC["confidence"]["hard_floor"]:
        lab = "Insufficient evidence"
    return c, lab


def aggregate_pillars(rows: dict[str, dict]) -> dict:
    """rows: indicator_id -> rating dict. Applies R6 (pillar scores, gates, overall)."""
    pillars: dict[str, list] = {}
    ids = {s.id: s for s in SPEC["indicators"]}
    ids["roa"] = IndicatorSpec("roa", "profitability", +1, 1.0)     # fallback for ROE when equity is n/m or unstable
    for i, r in rows.items():
        if ids[i].direction == 0 or r["colour"] == "n/a":
            continue
        pillars.setdefault(ids[i].pillar, []).append((i, r))
    hi, lo = SPEC["pillar_thresholds"]
    out = {}
    for p, items in pillars.items():
        score = float(np.mean([COLOUR_SCORE[r["colour"]] for _, r in items]))
        col = "Green" if score > hi else ("Red" if score < lo else "Yellow")
        gated = any(r.get("critical_breach") for _, r in items)
        if gated and col == "Green":
            col = "Yellow"
        out[p] = {"score": score, "colour": col, "n": len(items), "gated": gated}
    cols = [v["colour"] for v in out.values()]
    n_green, n_red = cols.count("Green"), cols.count("Red")
    if len(out) < 3:
        overall = "Insufficient evidence"
    elif out.get("strength", {}).get("colour") == "Red" or n_red >= 2:
        overall = "Red"
    elif (out.get("profitability", {}).get("colour", "Yellow") != "Red"
          and out.get("strength", {}).get("colour", "Yellow") != "Red" and n_green >= 3):
        overall = "Green"
    else:
        overall = "Yellow"
    partial = []
    if "strength" not in out:
        partial.append("Financial Strength not assessed")
        if overall == "Green":
            overall = "Yellow"           # an assessment that cannot see leverage/liquidity cannot be Green
    return {"pillars": out, "overall": overall, "partial": partial}


def rate_company(company: pd.DataFrame, industry: pd.DataFrame, fy: int, segment: str | None = None,
                 peer_pool: pd.DataFrame | None = None) -> dict:
    """End-to-end rating of one company-year against the industry benchmark.
    company/industry: canonical inputs (Rs. million) indexed by fy. industry must carry 'count','coverage_ratio','status'."""
    cov = industry["count"]
    bas = basis_policy(company, cov.reindex(company.index))      # company basis follows benchmark comparability
    mc = compute_metrics(company, bas)
    mi = compute_metrics(industry, basis=bas.reindex(industry.index).fillna("closing"))
    mi_hist = compute_metrics(industry, basis="closing")        # long, like-for-like-safe window for dispersion
    audited = industry["coverage_ratio"] >= 0.5
    rows, notes = {}, []
    for s in SPEC["indicators"]:
        i = s.id
        x, b = mc.loc[fy, i], mi.loc[fy, i]
        if pd.isna(x) or pd.isna(b):
            continue
        if i == "roe" and mc.loc[fy, "roe_flag"] in ("not_meaningful", "unstable"):
            notes.append(f"ROE {mc.loc[fy,'roe_flag']}: rated on ROA instead")
            i_use, x, b = "roa", mc.loc[fy, "roa"], mi.loc[fy, "roa"]
            s = IndicatorSpec("roa", s.pillar, +1, 1.0)
        hist = mi_hist.loc[audited[audited].index, s.id if s.id != "roa" else "roa"]
        if hist.notna().sum() < SPEC["min_history_years"] and peer_pool is None:
            continue
        sigma = robust_sigma(hist)
        src = "industry_history"
        r = rate_indicator(x, b, s, sigma, float(industry.loc[fy, "coverage_ratio"]), src)
        rows[s.id] = r
    # leverage gate: high-leverage ROE cannot be Green
    if "roe" in rows and rows["roe"]["colour"] == "Green":
        em_c, em_i = mc.loc[fy, "em"], mi.loc[fy, "em"]
        if em_c > SPEC["leverage_gate_em_multiple"] * em_i and mc.loc[fy, "roa"] <= mi.loc[fy, "roa"]:
            rows["roe"]["colour"] = "Yellow"; rows["roe"]["tag"] = "leverage-driven"
    agg = aggregate_pillars(rows)
    # critical gates that need more than one indicator
    if company.loc[fy, "net_worth"] <= 0:
        agg["pillars"]["strength"] = {"score": -1.0, "colour": "Red", "n": 0, "gated": True, "forced": "negative_equity"}
        agg["partial"] = [x for x in agg["partial"] if "Strength" not in x]
        if len(agg["pillars"]) >= 3:
            agg["overall"] = "Red"
    if "cfo" in company and (fy - 1) in company.index and company.loc[fy, "cfo"] < 0 and company.loc[fy - 1, "cfo"] < 0:
        for pl in ("strength", "efficiency"):
            if pl in agg["pillars"] and agg["pillars"][pl]["colour"] == "Green":
                agg["pillars"][pl].update(colour="Yellow", gated=True, forced="negative_cfo_two_years")
    n_coloured_specs = sum(1 for s in SPEC["indicators"] if s.direction != 0)
    n_pillar_specs = len({s.pillar for s in SPEC["indicators"] if s.direction != 0})
    n_rated = sum(1 for r in rows.values() if r["colour"] != "n/a")
    comps = {
        # completeness measures what could actually be rated (pillars and indicators), not raw field counts
        "data_completeness": 0.5 * len(agg["pillars"]) / n_pillar_specs + 0.5 * n_rated / n_coloured_specs,
        "benchmark_coverage": float(industry.loc[fy, "coverage_ratio"]),
        "vintage": 1.0 if industry.loc[fy, "status"] == "audited" else 0.6,
        "dispersion_source": 0.6 if peer_pool is None else 1.0,
        "comparability": comparability(float(company.loc[fy, "sales"]),
                                       float(industry.loc[fy, "sales"] / industry.loc[fy, "count"]), segment),
        "robustness": float(np.mean([r["modal_prob"] for r in rows.values()])) if rows else 0.0,
    }
    conf, label = confidence(comps)
    if label == "Insufficient evidence":
        agg["overall"] = "Insufficient evidence"     # withheld, never silently Red
    return {"fy": fy, "basis": mc.loc[fy, "basis"], "indicators": rows, **agg, "confidence": conf,
            "confidence_label": label, "confidence_components": comps, "notes": notes,
            "method_version": METHOD_VERSION, "engine_version": ENGINE_VERSION}


# --------------------------------------------------------------------------- evidence-unlock advisor
UNLOCK = {   # indicator -> (required fields, minimum years)
    "roe": (["pat", "net_worth"], 1), "pm": (["pat", "sales"], 1), "at": (["sales", "total_assets"], 1),
    "sales_growth": (["sales"], 2),
    "op_margin": (["pbt", "finance_cost", "depreciation", "other_income"], 1),
    "de": (["total_borrowings", "net_worth"], 1), "icr": (["pbt", "finance_cost"], 1),
    "current_ratio": (["current_assets", "current_liabilities"], 1),
    "cfo_pat": (["cfo", "pat"], 1), "inv_days": (["inventories", "sales"], 1),
    "rec_days": (["trade_receivables", "sales"], 1), "rd_sales": (["rd_expense", "sales"], 1),
    "five_factor_dupont": (["pbt", "finance_cost", "pat", "sales", "total_assets", "net_worth"], 1),
    "two_level_attribution": (["pat", "sales", "total_assets", "net_worth"], 2),
}


def advise(have_fields: set[str], n_years: int) -> dict:
    """Which indicators/pillars a given evidence set unlocks, and what the cheapest next fields are.
    Pure function used by the Data Lab to render the unlock ladder (blueprint section 16)."""
    ind_pillar = {s.id: s.pillar for s in SPEC["indicators"]}
    status, missing_count = {}, {}
    for i, (req, ny) in UNLOCK.items():
        miss = [f for f in req if f not in have_fields]
        ok = not miss and n_years >= ny
        status[i] = {"unlocked": ok, "missing_fields": miss, "needs_years": max(0, ny - n_years)}
    pillars = sorted({ind_pillar[i] for i, s in status.items() if s["unlocked"] and i in ind_pillar and
                      next(x for x in SPEC["indicators"] if x.id == i).direction != 0})
    # next best field = the one that unlocks the most currently-locked indicators
    gain = {}
    for i, s in status.items():
        if not s["unlocked"] and s["needs_years"] == 0:
            for f in s["missing_fields"]:
                gain[f] = gain.get(f, 0) + 1.0 / len(s["missing_fields"])
    nxt = sorted(gain.items(), key=lambda kv: -kv[1])
    n_col = sum(1 for s in SPEC["indicators"] if s.direction != 0)
    n_unl = sum(1 for i, s in status.items() if s["unlocked"] and i in ind_pillar and ind_pillar[i] != "innovation")
    n_pil = len({s.pillar for s in SPEC["indicators"] if s.direction != 0})
    est_completeness = 0.5 * len(pillars) / n_pil + 0.5 * n_unl / n_col
    return {"indicators": status, "pillars_rateable": pillars, "estimated_completeness": est_completeness,
            "overall_rateable": len(pillars) >= 3, "next_best_fields": [f for f, _ in nxt[:5]]}


# --------------------------------------------------------------------------- CLI demo
def _load(path):
    return pd.read_csv(path, index_col="fy")


if __name__ == "__main__":
    import sys, json
    ind = _load(sys.argv[1]); comp = _load(sys.argv[2]); fy = int(sys.argv[3])
    res = rate_company(comp, ind, fy, segment=(sys.argv[4] if len(sys.argv) > 4 else None))
    print(json.dumps(res, indent=2, default=lambda o: float(o) if isinstance(o, (np.floating,)) else str(o)))
