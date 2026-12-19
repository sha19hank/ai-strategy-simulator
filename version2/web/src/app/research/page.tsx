"use client";

import { useEffect, useState } from "react";
import { TrendChart } from "@/components/charts/TrendChart";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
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
        subtitle="Amber markers denote provisional years (low coverage). Drag bottom slider or scroll to zoom."
        action={<SignalBadge label={`Mode: ${series.cmie_display_mode}`} />}
      >
        <TrendChart
          label={selected.label}
          unit={selected.unit}
          points={series.points}
          regimeBreaks={overview.regime_breaks}
        />
      </Card>

      <Card title="Data Table" subtitle="Exact annual series returned by FastAPI.">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="py-2 pr-4">FY</th>
                <th className="py-2 pr-4">Value</th>
                <th className="py-2 pr-4">Basis</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Coverage</th>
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
