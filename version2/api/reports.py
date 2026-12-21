"""CSV and print-ready HTML/PDF report renderers for M7 company ratings."""
from __future__ import annotations

import csv
import html
import io
from typing import Any

# Canonical display units shared across HTML/PDF and CSV exports.
INDICATOR_UNITS: dict[str, str] = {
    "roe": "%",
    "roa": "%",
    "pm": "%",
    "op_margin": "%",
    "ebit_margin": "%",
    "sales_growth": "%",
    "rd_sales": "%",
    "de": "×",
    "icr": "×",
    "current_ratio": "×",
    "at": "×",
    "em": "×",
    "cfo_pat": "×",
    "inv_days": "d",
    "rec_days": "d",
}

CORE_PILLARS: tuple[str, ...] = ("profitability", "growth", "strength", "efficiency")


def _clean_zero(val: float, digits: int) -> float:
    return 0.0 if abs(val) < 0.5 * (10.0 ** (-digits)) else val


def _fmt_num(val: Any, digits: int = 2, unit: str = "") -> str:
    if val is None:
        return "n/a"
    try:
        f = _clean_zero(float(val), digits)
        return f"{f:.{digits}f}{unit}"
    except (TypeError, ValueError):
        return html.escape(str(val))


def _fmt_gap(val: Any, digits: int = 2, unit: str = "") -> str:
    if val is None:
        return "—"
    try:
        f = _clean_zero(float(val), digits)
        sign = "+" if f > 0 else ""
        return f"{sign}{f:.{digits}f}{unit}"
    except (TypeError, ValueError):
        return html.escape(str(val))


def _fmt_to_green(val: Any, colour: str, unit: str = "") -> str:
    if colour in ("Green", "n/a") or val is None:
        return "—"
    try:
        f = _clean_zero(float(val), 2)
        if f == 0.0:
            return "—"
        arrow = "↓" if f < 0 else "↑"
        return f"{arrow} {abs(f):.2f}{unit}"
    except (TypeError, ValueError):
        return "—"


def render_rating_csv(rating: dict[str, Any], company_name: str) -> str:
    """Render indicator ratings and provenance as a clean downloadable CSV."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["# company", company_name])
    writer.writerow(["# fy", rating.get("fy")])
    writer.writerow(["# overall", rating.get("overall")])
    writer.writerow(["# partial", "; ".join(rating.get("partial") or []) or "none"])
    writer.writerow(["# confidence", f"{rating.get('confidence', 0.0):.4f}", rating.get("confidence_label")])
    writer.writerow(["# confidence_note", "Reliability of data & benchmark, not business quality"])
    writer.writerow(["# method_version", rating.get("method_version")])
    writer.writerow(["# spec_hash", rating.get("spec_hash")])
    writer.writerow(["# data_version", rating.get("data_version")])
    writer.writerow(["# engine_version", rating.get("engine_version")])
    writer.writerow(["# benchmark_id", rating.get("benchmark_id")])
    writer.writerow(["# ratio_basis", rating.get("basis")])
    writer.writerow(["# dispersion_basis", rating.get("dispersion_basis")])
    writer.writerow(["# privacy_mode", rating.get("privacy_mode", "ephemeral")])
    writer.writerow([])
    writer.writerow(
        [
            "indicator",
            "unit",
            "value",
            "benchmark",
            "gap",
            "tau",
            "colour",
            "p_green",
            "p_yellow",
            "p_red",
            "modal_prob",
            "x_to_green",
            "flag",
            "tag",
        ]
    )
    indicators: dict[str, dict[str, Any]] = rating.get("indicators", {})
    for ind_id, row in indicators.items():
        probs = row.get("probs") or {}
        writer.writerow(
            [
                ind_id,
                INDICATOR_UNITS.get(ind_id, ""),
                row.get("value"),
                row.get("benchmark"),
                row.get("gap"),
                row.get("tau"),
                row.get("colour"),
                probs.get("Green"),
                probs.get("Yellow"),
                probs.get("Red"),
                row.get("modal_prob"),
                row.get("x_to_green"),
                row.get("flag", ""),
                row.get("tag", ""),
            ]
        )
    return buf.getvalue()


def render_rating_html(
    payload: dict[str, Any],
    company_name: str,
    caveats: list[str],
) -> str:
    """Render a self-contained print-ready HTML report (Save as PDF via browser print)."""
    rating: dict[str, Any] = payload["rating"]
    insights: list[dict[str, Any]] = payload.get("insights", [])
    two_level: dict[str, Any] | None = payload.get("two_level_attribution")
    safe_name = html.escape(company_name or "Unnamed Company")
    fy = html.escape(str(rating.get("fy", "")))
    overall = html.escape(str(rating.get("overall", "")))
    conf_label = html.escape(str(rating.get("confidence_label", "")))
    conf_val = _fmt_num(rating.get("confidence"), 3)
    ratio_basis = html.escape(str(rating.get("basis", "average")))
    disp_basis = html.escape(str(rating.get("dispersion_basis", "closing")))
    privacy_mode = html.escape(str(rating.get("privacy_mode", "ephemeral")))
    partial_list: list[str] = list(rating.get("partial") or [])
    stmt_status = str(payload.get("statement_status") or "").lower()

    colour_cls = {
        "Green": "badge-green",
        "Yellow": "badge-yellow",
        "Red": "badge-red",
    }
    overall_badge = (
        " <span class='badge badge-yellow' style='vertical-align:middle;margin-left:6px'>Partial</span>"
        if partial_list
        else ""
    )
    overall_sub = (
        f"<div class='subnote'>{html.escape('; '.join(partial_list))}</div>"
        if partial_list
        else ""
    )

    conf_tags: list[str] = []
    if stmt_status == "unaudited":
        conf_tags.append("unaudited inputs")
    if partial_list:
        conf_tags.append("partial fields")
    conf_sub = (
        "Reliability of data &amp; benchmark — not business quality"
        + (f" ({html.escape(', '.join(conf_tags))})" if conf_tags else "")
    )

    pillars_map: dict[str, dict[str, Any]] = rating.get("pillars") or {}
    ordered_pillars = list(CORE_PILLARS) + [p for p in pillars_map if p not in CORE_PILLARS]
    pillar_rows = ""
    for pname in ordered_pillars:
        pinfo = pillars_map.get(pname)
        if pinfo is None:
            pillar_rows += (
                f"<tr style='color:#64748b'><td>{html.escape(pname.title())}</td>"
                f"<td>—</td>"
                f"<td><span class='badge badge-neutral'>Not assessed (missing)</span></td>"
                f"<td>0</td></tr>"
            )
            continue
        cls = colour_cls.get(str(pinfo.get("colour")), "badge-neutral")
        forced = html.escape(str(pinfo.get("forced") or ""))
        note = f" ({forced})" if forced else (" (gated)" if pinfo.get("gated") else "")
        pillar_rows += (
            f"<tr><td>{html.escape(pname.title())}</td>"
            f"<td>{_fmt_num(pinfo.get('score'), 2)}</td>"
            f"<td><span class='badge {cls}'>{html.escape(str(pinfo.get('colour')))}{note}</span></td>"
            f"<td>{html.escape(str(pinfo.get('n', 0)))}</td></tr>"
        )

    ind_rows = ""
    for ind_id, row in (rating.get("indicators") or {}).items():
        unit = INDICATOR_UNITS.get(ind_id, "")
        col_str = str(row.get("colour"))
        cls = colour_cls.get(col_str, "badge-neutral")
        probs = row.get("probs") or {}
        disp = (
            html.escape(str(row.get("display")))
            if row.get("display")
            else _fmt_num(row.get("value"), 2, unit)
        )
        tag = f" [{html.escape(str(row.get('tag')))}]" if row.get("tag") else ""

        if not probs:
            stab_cell = "—"
        else:
            p_g = float(probs.get("Green", 0.0)) * 100.0
            p_y = float(probs.get("Yellow", 0.0)) * 100.0
            p_r = float(probs.get("Red", 0.0)) * 100.0
            if row.get("tag") == "leverage-driven" and col_str != "Green":
                stab_cell = f"Capped → Yellow (pre-gate*: {_fmt_num(p_g, 0)}% G)"
            else:
                parts = []
                if p_g >= 0.5 or (p_y < 0.5 and p_r < 0.5):
                    parts.append(f"{_fmt_num(p_g, 0)}% G")
                if p_y >= 0.5:
                    parts.append(f"{_fmt_num(p_y, 0)}% Y")
                if p_r >= 0.5:
                    parts.append(f"{_fmt_num(p_r, 0)}% R")
                stab_cell = " · ".join(parts)

        bench_cell = _fmt_num(row.get("benchmark"), 2, unit) if row.get("benchmark") is not None else "—"
        gap_cell = _fmt_gap(row.get("gap"), 2, unit) if row.get("gap") is not None else "—"
        tau_cell = _fmt_num(row.get("tau"), 3, unit) if row.get("tau") is not None else "—"
        delta_cell = _fmt_to_green(row.get("x_to_green"), col_str, unit)

        ind_rows += (
            f"<tr><td><code>{html.escape(ind_id)}</code>{tag}</td>"
            f"<td>{disp}</td>"
            f"<td>{bench_cell}</td>"
            f"<td>{gap_cell}</td>"
            f"<td>{tau_cell}</td>"
            f"<td><span class='badge {cls}'>{html.escape(col_str)}</span></td>"
            f"<td style='white-space:nowrap'>{stab_cell}</td>"
            f"<td style='white-space:nowrap'>{delta_cell}</td></tr>"
        )

    trace: dict[str, Any] | None = payload.get("overall_trace")
    trace_section = ""
    if trace:
        rule_rows = ""
        for rr in trace.get("rules", []):
            mark = "<strong>✓ MATCHED</strong>" if rr.get("matched") else "—"
            style = "background:#eff4ff;" if rr.get("matched") else ""
            rule_rows += (
                f"<tr style='{style}'><td>{html.escape(str(rr.get('label')))}</td>"
                f"<td>{html.escape(str(rr.get('actual')))}</td>"
                f"<td>{mark}</td></tr>"
            )
        override_html = ""
        if trace.get("overrides"):
            ov_items = "".join(
                f"<li><strong>{html.escape(str(o['scope']))} — {html.escape(str(o['effect']))}:</strong> "
                f"{html.escape(str(o['reason']))}</li>"
                for o in trace["overrides"]
            )
            override_html = (
                "<div style='margin-top:8px;padding:8px 10px;border:1px solid #fde68a;"
                "background:#fef7ec;border-radius:8px;font-size:11px'>"
                "<strong>Safety Gate Overrides &amp; Active Caps:</strong>"
                f"<ul style='margin:4px 0 0;padding-left:18px'>{ov_items}</ul></div>"
            )
        trace_section = (
            "<section><h2>How the Overall Rating Was Decided</h2>"
            f"<p style='font-size:12px;margin:0 0 8px'><strong>{html.escape(str(trace.get('summary')))}</strong></p>"
            "<table><thead><tr><th>Rule (evaluated in order)</th><th>This Company</th><th>Result</th></tr></thead>"
            f"<tbody>{rule_rows}</tbody></table>{override_html}</section>"
        )

    conf_rows = ""
    for cname, cval in (rating.get("confidence_components") or {}).items():
        conf_rows += f"<tr><td>{html.escape(cname)}</td><td>{_fmt_num(cval, 3)}</td></tr>"

    if two_level and two_level.get("rows"):
        arows = ""
        for r in two_level["rows"]:
            arows += (
                f"<tr><td><code>{html.escape(str(r['factor']))}</code></td>"
                f"<td>{_fmt_num(r['industry_pp'], 3)}</td>"
                f"<td>{_fmt_num(r['specific_pp'], 3)}</td>"
                f"<td><strong>{_fmt_num(r['total_pp'], 3)}</strong></td></tr>"
            )
        attr_section = (
            f"<h2>Two-Level ROE Attribution (FY{html.escape(str(two_level['y0']))} → FY{html.escape(str(two_level['y1']))}, closing basis)</h2>"
            "<table><thead><tr><th>Factor</th><th>Industry-wide (pp)</th><th>Company-specific (pp)</th><th>Total (pp)</th></tr></thead>"
            f"<tbody>{arows}</tbody></table>"
        )
    else:
        attr_section = (
            "<h2>Two-Level ROE Attribution</h2>"
            "<p style='font-size:12px;color:#64748b;margin:0'>"
            "Unavailable for this period: log-LMDI attribution requires an earlier comparison year and "
            "strictly positive ROE, Asset Turnover, PAT Margin, and Equity Multiplier on a closing basis."
            "</p>"
        )

    insight_items = "".join(
        f"<li><strong>{html.escape(str(i['title']))}:</strong> {html.escape(str(i['body']))}</li>"
        for i in insights
    )
    caveat_items = "".join(f"<li>{html.escape(c)}</li>" for c in caveats)

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>{safe_name} — FY{fy} Benchmark Signal Report</title>
<style>
  body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #141c2b; max-width: 960px; margin: 0 auto; padding: 32px; line-height: 1.45; }}
  h1 {{ font-size: 22px; margin: 0 0 4px; }}
  h2 {{ font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #4a576d; margin: 24px 0 8px; border-bottom: 1px solid #e2e7ef; padding-bottom: 4px; }}
  .meta {{ font-size: 12px; color: #64748b; margin-bottom: 20px; }}
  .subnote {{ font-size: 10px; color: #64748b; margin-top: 4px; line-height: 1.35; }}
  .summary {{ display: flex; gap: 16px; margin: 16px 0 8px; }}
  .box {{ flex: 1; border: 1px solid #e2e7ef; border-radius: 10px; padding: 12px 16px; background: #f8f9fb; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 12px; }}
  th, td {{ text-align: left; padding: 6px 8px; border-bottom: 1px solid #e2e7ef; }}
  th {{ color: #64748b; font-size: 11px; text-transform: uppercase; }}
  .badge {{ display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }}
  .badge-green {{ background: #ecf9f7; color: #0f766e; }}
  .badge-yellow {{ background: #fef7ec; color: #b45309; }}
  .badge-red {{ background: #fef2f2; color: #b91c1c; }}
  .badge-neutral {{ background: #f1f5f9; color: #475569; }}
  .prov {{ font-family: ui-monospace, monospace; font-size: 11px; background: #f8f9fb; border: 1px solid #e2e7ef; border-radius: 8px; padding: 12px; }}
  .print-btn {{ float: right; padding: 6px 12px; background: #1d4ed8; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-size: 12px; }}
  section {{ break-inside: avoid; page-break-inside: avoid; }}
  @media print {{ .print-btn {{ display: none; }} body {{ padding: 0; }} }}
</style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  <h1>{safe_name} — FY{fy} Benchmark Signal Report</h1>
  <div class="meta">AI Strategy Simulator V2 · Benchmark signal only (not credit rating or investment advice)</div>
  <div class="summary">
    <div class="box"><div class="meta" style="margin:0">Overall Signal</div><div style="font-size:20px;font-weight:700;margin-top:4px">{overall}{overall_badge}</div>{overall_sub}</div>
    <div class="box"><div class="meta" style="margin:0">Confidence</div><div style="font-size:20px;font-weight:700;margin-top:4px">{conf_label} ({conf_val})</div><div class="subnote">{conf_sub}</div></div>
    <div class="box"><div class="meta" style="margin:0">Basis / Privacy</div><div style="font-size:14px;font-weight:600;margin-top:6px">{ratio_basis} · {privacy_mode}</div><div class="subnote">Ratios: {ratio_basis} balance · σ &amp; ΔROE: {disp_basis} balance</div></div>
  </div>
  <div class="subnote" style="margin-bottom:14px">
    <em>Basis note:</em> Current-year stock ratios (ROE, AT) use <strong>{ratio_basis}</strong> balances (opening + closing ÷ 2) when a prior year exists, while historical volatility (τ/σ) and log-LMDI ΔROE attribution use <strong>{disp_basis}</strong> balances so industry firm-count shifts never distort comparisons.
  </div>

  <section>
  <h2>Pillar Summary</h2>
  <table><thead><tr><th>Pillar</th><th>Score</th><th>Signal</th><th>Indicators</th></tr></thead><tbody>{pillar_rows}</tbody></table>
  </section>

  {trace_section}

  <section>
  <h2>Indicator Breakdown</h2>
  <p style="font-size:11px;color:#64748b;margin:0 0 8px"><em>Note:</em> <strong>Stability (G / Y / R)</strong> is pre-gate signal stability across 4,000 tolerance/coverage stress-test draws — not the financial ratio itself. Rows marked <strong>pre-gate*</strong> passed Green statistically but were overridden to Yellow by a safety gate. <strong>Δ to Green</strong> shows the arithmetic move needed to cross the Green threshold (↑ increase / ↓ decrease).</p>
  <table><thead><tr><th>Indicator</th><th>Value</th><th>Benchmark</th><th>Gap</th><th style="text-transform:none">τ</th><th>Signal</th><th>Stability (G / Y / R)</th><th>Δ to Green</th></tr></thead><tbody>{ind_rows}</tbody></table>
  </section>

  <section>
  <h2>Six-Component Confidence</h2>
  <p style="font-size:11px;color:#64748b;margin:0 0 8px">Geometric mean of 6 reliability checks (any component &lt; 0.30 withholds the rating). High confidence reflects benchmark/data reliability, not financial health.</p>
  <table><thead><tr><th>Component</th><th>Score (0–1)</th></tr></thead><tbody>{conf_rows}</tbody></table>
  </section>

  <section>{attr_section}</section>

  <section>
  <h2>Rule-Based Insights (Templates Only)</h2>
  <ul>{insight_items}</ul>
  </section>

  <section>
  <h2>Caveats</h2>
  <ul>{caveat_items}</ul>
  </section>

  <section>
  <h2>Reproducibility &amp; Provenance</h2>
  <div class="prov">
    method_version: {html.escape(str(rating.get('method_version')))}<br/>
    engine_version: {html.escape(str(rating.get('engine_version')))}<br/>
    data_version: {html.escape(str(rating.get('data_version')))}<br/>
    benchmark_id: {html.escape(str(rating.get('benchmark_id')))}<br/>
    ratio_basis: {ratio_basis} | dispersion_basis: {disp_basis}<br/>
    spec_hash: {html.escape(str(rating.get('spec_hash')))}<br/>
    privacy_mode: {privacy_mode}
  </div>
  </section>
</body>
</html>"""
