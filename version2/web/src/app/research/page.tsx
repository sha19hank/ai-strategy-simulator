"use client";

import { useEffect, useState } from "react";
import { TrendChart } from "@/components/charts/TrendChart";
import { Card } from "@/components/ui/Card";
import { ChartExplainDrawer } from "@/components/ui/ChartExplainDrawer";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import { METRIC_GLOSSARY } from "@/lib/glossary";
import type { IndustryOverview, MetricSeriesResponse } from "@/lib/types";

const METRIC_OPTIONS = [
  { id: "roe", label: "ROE", unit: "%" },
  { id: "op_margin", label: "Operating Margin", unit: "%" },
  { id: "pm", label: "PAT Margin", unit: "%" },
  { id: "at", label: "Asset Turnover", unit: "x" },
  { id: "em", label: "Equity Multiplier", unit: "x" },
  { id: "sales_growth", label: "Sales Growth (LFL)", unit: "%" },
  { id: "de", label: "Debt / Equity", unit: "x" },
  { id: "icr", label: "Interest Coverage", unit: "x" },
  { id: "current_ratio", label: "Current Ratio", unit: "x" },
  { id: "cfo_pat", label: "CFO / PAT", unit: "x" },
  { id: "inv_days", label: "Inventory Days", unit: "d" },
  { id: "rec_days", label: "Receivable Days", unit: "d" },
  { id: "rd_sales", label: "R&D / Sales", unit: "%" },
];

function ColumnTooltip({
  label,
  title,
  body,
  extra,
  align = "left",
}: {
  label: string;
  title: string;
  body: string;
  extra?: string;
  align?: "left" | "right";
}) {
  return (
    <span className="group relative inline-flex cursor-help items-center gap-1 outline-none" tabIndex={0}>
      <span className="underline decoration-[var(--border-strong)] decoration-dotted underline-offset-4 transition-colors group-hover:text-[var(--accent)] group-hover:decoration-[var(--accent)]">
        {label}
      </span>
      <span
        role="tooltip"
        className={`pointer-events-none invisible absolute top-full z-30 mt-2 w-72 rounded-xl border border-[var(--border-strong)] bg-white p-3 text-left font-sans text-[11px] font-normal normal-case tracking-normal text-[var(--ink-secondary)] opacity-0 shadow-lg transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100 ${
          align === "right" ? "right-0" : "left-0"
        }`}
      >
        <span className="block text-xs font-semibold text-[var(--ink-primary)]">{title}</span>
        <span className="mt-1 block leading-relaxed">{body}</span>
        {extra && (
          <span className="mt-1.5 block rounded-md bg-[var(--accent-soft)] px-2 py-1 font-mono text-[10px] text-[var(--accent)]">
            {extra}
          </span>
        )}
      </span>
    </span>
  );
}

export default function ResearchPage() {
  const [selected, setSelected] = useState(METRIC_OPTIONS[0]);
  const [overview, setOverview] = useState<IndustryOverview | null>(null);
  const [series, setSeries] = useState<MetricSeriesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getOverview("pharma_in").then(setOverview).catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    api
      .getMetricSeries(selected.id, "pharma_in")
      .then(setSeries)
      .catch((e: Error) => setError(e.message));
  }, [selected.id]);

  if (error) return <ApiErrorState message={error} />;
  if (!overview || !series) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Industry Research</h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Explore multi-year ratios with zoom sliders and structural regime-break annotations.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {METRIC_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setSelected(opt)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
              selected.id === opt.id
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <Card
        title={`${selected.label} — FY2017 to FY2026`}
        subtitle="Amber markers denote provisional years (low coverage). Drag bottom slider or scroll to zoom. Hover vertical dashed lines for full event notes."
        action={
          <div className="flex items-center gap-2">
            <ChartExplainDrawer
              title={METRIC_GLOSSARY[selected.id]?.label ?? selected.label}
              takeaway={METRIC_GLOSSARY[selected.id]?.short ?? "Tracks how this industry metric evolved over the last decade."}
              howToRead={[
                "Blue smooth line tracks audited aggregate corporate ratios computed from raw sums.",
                "Amber dot marks incomplete provisional years (FY2026) — inspect with caution.",
                "Vertical dashed lines show structural policy/macro events; hover them for full context.",
                "Scroll on the chart or drag the bottom slider to zoom into any year range.",
              ]}
              watchOut={[
                METRIC_GLOSSARY[selected.id]?.trap ?? "Always compare alongside margin, cash flow, and balance-sheet strength.",
              ]}
              formula={METRIC_GLOSSARY[selected.id]?.formula}
            />
            <SignalBadge label={series.cmie_display_mode === "derived_only" ? "Ratios view" : "Full local"} />
          </div>
        }
      >
        <TrendChart
          label={selected.label}
          unit={selected.unit}
          points={series.points}
          regimeBreaks={overview.regime_breaks}
        />
      </Card>

      <Card
        title="Data Table"
        subtitle="Exact annual series returned by FastAPI. 'average' uses the 2-year mean of Assets/Equity (matches CMIE); 'closing' uses year-end balance only (used when the prior year is missing or sample count shifts sharply, like FY2017 & FY2026)."
      >
        <div className="overflow-x-auto pb-2">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="py-2 pr-4">FY</th>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label="Value"
                    title={`${selected.label} (${selected.unit})`}
                    body={
                      METRIC_GLOSSARY[selected.id]?.short ??
                      "Sector-wide ratio computed directly from raw CMIE corporate-sector totals (formula parity — never a simple average of individual firms)."
                    }
                    extra={METRIC_GLOSSARY[selected.id]?.formula}
                  />
                </th>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label="Basis"
                    title="Balance-Sheet Basis (average vs closing)"
                    body="Stock items like Assets and Net Worth can be averaged across two years or taken at year-end. 'average' matches CMIE standard ratios; 'closing' is used automatically when the prior year is missing (FY2017) or when the reporting firm count shifts >10% (FY2026) so denominator changes never distort the ratio."
                    extra="average = (B_t + B_{t−1}) / 2 · closing = B_t"
                  />
                </th>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label="Status"
                    title="Filing & Audit Status"
                    body="'audited' means the year meets the full-sample coverage threshold (≥50%) and can be used in company ratings. 'provisional' means filings are still incomplete (e.g. FY2026) — shown for context only and locked out of rating comparisons."
                    extra="audited ≥ 50% coverage · provisional < 50%"
                  />
                </th>
                <th className="py-2">
                  <ColumnTooltip
                    label="Coverage"
                    title="Sample Coverage Ratio"
                    body="Share of the Indian Pharma corporate universe that has reported audited annual financials for that fiscal year, relative to the peak reporting year. Lower coverage raises benchmark uncertainty (wider tolerance band τ)."
                    extra="coverage_t = firms_t / max(firms)"
                    align="right"
                  />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
              {series.points.map((p) => (
                <tr key={p.fy}>
                  <td className="py-2 pr-4 font-sans font-medium">FY{p.fy}</td>
                  <td className="py-2 pr-4">
                    {p.value == null ? "n/a" : `${p.value.toFixed(2)}${selected.unit}`}
                  </td>
                  <td className="py-2 pr-4 font-sans text-[var(--ink-secondary)]">{p.basis ?? "—"}</td>
                  <td className="py-2 pr-4 font-sans">
                    <SignalBadge
                      label={p.status}
                      tone={p.status === "audited" ? "green" : "yellow"}
                    />
                  </td>
                  <td className="py-2 text-[var(--ink-secondary)]">
                    {(p.coverage_ratio * 100).toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
