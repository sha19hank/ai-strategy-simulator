"""CSV and print-ready HTML/PDF report renderers for M7 company ratings."""
from __future__ import annotations

import csv
import html
import io
from typing import Any


def render_rating_csv(rating: dict[str, Any], company_name: str) -> str:
    """Render indicator ratings and provenance as a clean downloadable CSV."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["# company", company_name])
    writer.writerow(["# fy", rating.get("fy")])
    writer.writerow(["# overall", rating.get("overall")])
    writer.writerow(["# confidence", f"{rating.get('confidence', 0.0):.4f}", rating.get("confidence_label")])
    writer.writerow(["# method_version", rating.get("method_version")])
    writer.writerow(["# spec_hash", rating.get("spec_hash")])
    writer.writerow(["# data_version", rating.get("data_version")])
    writer.writerow(["# engine_version", rating.get("engine_version")])
    writer.writerow(["# benchmark_id", rating.get("benchmark_id")])
    writer.writerow(["# dispersion_basis", rating.get("dispersion_basis")])
    writer.writerow(["# privacy_mode", rating.get("privacy_mode", "ephemeral")])
    writer.writerow([])
    writer.writerow(
        [
            "indicator",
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


def _fmt_num(val: Any, digits: int = 2) -> str:
    if val is None:
        return "n/a"
    try:
        return f"{float(val):.{digits}f}"
    except (TypeError, ValueError):
        return html.escape(str(val))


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

    colour_cls = {
        "Green": "badge-green",
        "Yellow": "badge-yellow",
        "Red": "badge-red",
    }

    pillar_rows = ""
    for pname, pinfo in (rating.get("pillars") or {}).items():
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
        cls = colour_cls.get(str(row.get("colour")), "badge-neutral")
        probs = row.get("probs") or {}
        disp = html.escape(str(row.get("display"))) if row.get("display") else _fmt_num(row.get("value"), 2)
        tag = f" [{html.escape(str(row.get('tag')))}]" if row.get("tag") else ""
        pre_green = float(probs.get("Green", 0.0)) * 100.0 if probs else None
        if not probs:
            p_green_cell = "—"
        elif row.get("tag") == "leverage-driven" and row.get("colour") != "Green":
            p_green_cell = f"{_fmt_num(pre_green, 0)}% pre-gate*"
        else:
            p_green_cell = f"{_fmt_num(pre_green, 0)}%"
        ind_rows += (
            f"<tr><td><code>{html.escape(ind_id)}</code>{tag}</td>"
            f"<td>{disp}</td>"
            f"<td>{_fmt_num(row.get('benchmark'), 2)}</td>"
            f"<td>{_fmt_num(row.get('gap'), 2)}</td>"
            f"<td>{_fmt_num(row.get('tau'), 3)}</td>"
            f"<td><span class='badge {cls}'>{html.escape(str(row.get('colour')))}</span></td>"
            f"<td>{p_green_cell}</td>"
            f"<td>{_fmt_num(row.get('x_to_green'), 2)}</td></tr>"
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
            override_html = f"<div style='margin-top:8px;padding:8px 10px;border:1px solid #fde68a;background:#fef7ec;border-radius:8px;font-size:11px'><strong>Safety Gate Overrides Applied:</strong><ul style='margin:4px 0 0;padding-left:18px'>{ov_items}</ul></div>"
        trace_section = (
            "<section><h2>How the Overall Rating Was Decided</h2>"
            f"<p style='font-size:12px;margin:0 0 8px'><strong>{html.escape(str(trace.get('summary')))}</strong></p>"
            "<table><thead><tr><th>Rule (evaluated in order)</th><th>This Company</th><th>Result</th></tr></thead>"
            f"<tbody>{rule_rows}</tbody></table>{override_html}</section>"
        )

    conf_rows = ""
    for cname, cval in (rating.get("confidence_components") or {}).items():
        conf_rows += f"<tr><td>{html.escape(cname)}</td><td>{_fmt_num(cval, 3)}</td></tr>"

    attr_section = ""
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
  body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #141c2b; max-width: 920px; margin: 0 auto; padding: 32px; line-height: 1.45; }}
  h1 {{ font-size: 22px; margin: 0 0 4px; }}
  h2 {{ font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #4a576d; margin: 24px 0 8px; border-bottom: 1px solid #e2e7ef; padding-bottom: 4px; }}
  .meta {{ font-size: 12px; color: #64748b; margin-bottom: 20px; }}
  .summary {{ display: flex; gap: 16px; margin: 16px 0; }}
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
    <div class="box"><div class="meta" style="margin:0">Overall Signal</div><div style="font-size:20px;font-weight:700;margin-top:4px">{overall}</div></div>
    <div class="box"><div class="meta" style="margin:0">Confidence</div><div style="font-size:20px;font-weight:700;margin-top:4px">{conf_label} ({conf_val})</div></div>
    <div class="box"><div class="meta" style="margin:0">Basis / Privacy</div><div style="font-size:14px;font-weight:600;margin-top:6px">{html.escape(str(rating.get('basis')))} · {html.escape(str(rating.get('privacy_mode', 'ephemeral')))}</div></div>
  </div>

  <section>
  <h2>Pillar Summary</h2>
  <table><thead><tr><th>Pillar</th><th>Score</th><th>Signal</th><th>Indicators</th></tr></thead><tbody>{pillar_rows}</tbody></table>
  </section>

  {trace_section}

  <section>
  <h2>Indicator Breakdown</h2>
  <p style="font-size:11px;color:#64748b;margin:0 0 8px"><em>Note:</em> <strong>P(Green)</strong> is pre-gate signal stability across 4,000 tolerance/coverage stress-test draws — not the financial ratio itself. Rows marked <strong>pre-gate*</strong> passed Green statistically but were overridden to Yellow by a safety gate (see above).</p>
  <table><thead><tr><th>Indicator</th><th>Value</th><th>Benchmark</th><th>Gap</th><th style="text-transform:none">τ</th><th>Signal</th><th>P(Green)</th><th>Δ to Green</th></tr></thead><tbody>{ind_rows}</tbody></table>
  </section>

  <section>
  <h2>Six-Component Confidence</h2>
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
    dispersion_basis: {html.escape(str(rating.get('dispersion_basis')))}<br/>
    spec_hash: {html.escape(str(rating.get('spec_hash')))}<br/>
    privacy_mode: {html.escape(str(rating.get('privacy_mode', 'ephemeral')))}
  </div>
  </section>
</body>
</html>"""
