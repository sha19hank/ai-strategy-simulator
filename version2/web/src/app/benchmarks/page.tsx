"use client";

import { Activity, FlaskConical, Gauge, Shield, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { ColumnTooltip } from "@/components/ui/ColumnTooltip";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import { METRIC_GLOSSARY } from "@/lib/glossary";
import type { BenchmarksResponse } from "@/lib/types";

const FY_CHOICES = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018];

const PILLAR_INFO = [
  {
    name: "Profitability",
    note: "Earning power from equity and sales",
    items: ["roe", "pm", "op_margin"],
    icon: TrendingUp,
    cardCls: "border-teal-200/80 bg-gradient-to-b from-[#ecf9f7]/80 to-white",
    iconCls: "bg-[#ecf9f7] text-[var(--signal-green)]",
    chipCls: "border-teal-200 bg-white text-[var(--signal-green)]",
  },
  {
    name: "Growth",
    note: "Matched-sample revenue expansion",
    items: ["sales_growth"],
    icon: Activity,
    cardCls: "border-blue-200/80 bg-gradient-to-b from-[#eff4ff]/90 to-white",
    iconCls: "bg-[var(--accent-soft)] text-[var(--accent)]",
    chipCls: "border-blue-200 bg-white text-[var(--accent)]",
  },
  {
    name: "Strength",
    note: "Leverage & liquidity safety buffers",
    items: ["de", "icr", "current_ratio"],
    icon: Shield,
    cardCls: "border-amber-200/80 bg-gradient-to-b from-[#fef7ec]/85 to-white",
    iconCls: "bg-[var(--signal-yellow-bg)] text-[var(--signal-yellow)]",
    chipCls: "border-amber-200 bg-white text-[var(--signal-yellow)]",
  },
  {
    name: "Efficiency",
    note: "Asset turns, cash & working capital",
    items: ["at", "cfo_pat", "inv_days", "rec_days"],
    icon: Gauge,
    cardCls: "border-slate-300/80 bg-gradient-to-b from-[#f1f5f9]/90 to-white",
    iconCls: "bg-slate-200/70 text-[var(--ink-primary)]",
    chipCls: "border-slate-300 bg-white text-[var(--ink-primary)]",
  },
];

export default function BenchmarksPage() {
  const [fy, setFy] = useState(2025);
  const [data, setData] = useState<BenchmarksResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getBenchmarks(fy, "pharma_in").then(setData).catch((e: Error) => setError(e.message));
  }, [fy]);

  if (error) return <ApiErrorState message={error} />;
  if (!data) return <LoadingSkeleton />;

  const entries = Object.entries(data.indicators);
  const roeRow = data.indicators.roe;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Benchmarks &amp; Tolerance Bands</h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Hover over any table header or indicator name to see what it measures and its exact formula.
          </p>
        </div>
        <select
          value={fy}
          onChange={(e) => setFy(Number(e.target.value))}
          className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)]"
        >
          {FY_CHOICES.map((y) => (
            <option key={y} value={y}>
              FY{y}
            </option>
          ))}
        </select>
      </header>

      {/* Highlighted core G/Y/R signal rule strip */}
      <div className="rounded-xl border border-blue-200/80 bg-[var(--accent-soft)] p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
          <span className="font-semibold text-[var(--accent)]">How signals are decided:</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-teal-200/70 bg-[var(--signal-green-bg)] px-2.5 py-0.5 text-[var(--signal-green)]">
            Green if gap &gt; +τ
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/70 bg-[var(--signal-yellow-bg)] px-2.5 py-0.5 text-[var(--signal-yellow)]">
            Yellow inside [−τ, +τ]
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-red-200/70 bg-[var(--signal-red-bg)] px-2.5 py-0.5 text-[var(--signal-red)]">
            Red if gap &lt; −τ
          </span>
        </div>
        {roeRow && (
          <p className="mt-2 text-[11px] text-[var(--ink-secondary)]">
            Example (FY{data.fy} ROE): center <strong>{roeRow.value.toFixed(2)}%</strong>, tolerance{" "}
            <strong>τ = {roeRow.tau.toFixed(2)} pp</strong> → above{" "}
            <strong>{(roeRow.value + roeRow.tau).toFixed(2)}%</strong> is Green, below{" "}
            <strong>{(roeRow.value - roeRow.tau).toFixed(2)}%</strong> is Red, in between is Yellow.
          </p>
        )}
      </div>

      {/* Highlighted 4-Pillar Guide with crisp parameter chips */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {PILLAR_INFO.map((p) => {
          const Icon = p.icon;
          return (
            <div
              key={p.name}
              className={`rounded-xl border p-4 shadow-sm transition-shadow hover:shadow-md ${p.cardCls}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${p.iconCls}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="text-sm font-semibold text-[var(--ink-primary)]">{p.name}</div>
                </div>
                <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-muted)] ring-1 ring-black/5">
                  {p.items.length}
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-[var(--ink-secondary)]">{p.note}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {p.items.map((metricId) => (
                  <code
                    key={metricId}
                    title={METRIC_GLOSSARY[metricId]?.short}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold shadow-[0_1px_1px_rgba(15,23,42,0.03)] ${p.chipCls}`}
                  >
                    {metricId}
                  </code>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <SignalBadge label={`Coverage: ${(data.coverage_ratio * 100).toFixed(1)}%`} tone="green" />
        <SignalBadge label={`Status: ${data.status}`} tone={data.status === "audited" ? "green" : "yellow"} />
        <SignalBadge label={`Dispersion: ${data.dispersion_basis} basis`} />
        <SignalBadge label={`Rules: ${data.provenance.method_version}`} tone="accent" />
      </div>

      <Card
        title={`FY${data.fy} Indicator Thresholds`}
        subtitle="Hover or focus any column header or indicator ID to view its plain-English definition and formula."
      >
        <div className="overflow-visible">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label="Indicator"
                    title="Financial Metric ID"
                    body="Canonical metric identifier used across charts, rating tables, and CSV/PDF exports. Hover any row's ID below for its exact formula."
                    extra="11 scored + 2 guardrail/context = 13 rows"
                  />
                </th>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label="Pillar"
                    title="Rating Pillar"
                    body="Group into which this metric feeds (+1 Green, 0 Yellow, −1 Red averaged inside its pillar). Innovation (rd_sales) is context-only; roa is a safety-gate & fallback metric."
                    extra="Profitability · Growth · Strength · Efficiency"
                  />
                </th>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label="Dir"
                    title="Scoring Direction"
                    body="Shows which arrow means Green for each row: ↑ means higher is better (e.g. roe, pm), ↓ means lower is better (e.g. de, inv_days), and 'context' is unscored (rd_sales)."
                    extra="↑ e.g. roe · ↓ e.g. de · context: rd_sales"
                  />
                </th>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label="Center (B)"
                    title="Industry Benchmark Center (B)"
                    body={`The audited FY${data.fy} Indian Pharma aggregate value used as the center of the tolerance band. Computed directly from raw sector sums (formula parity).`}
                    extra="gap = direction × (company − B)"
                  />
                </th>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label={
                      <>
                        <span className="normal-case">σ</span> (MAD)
                      </>
                    }
                    title="Historical Volatility (σ)"
                    body="Robust standard deviation across audited prior years, computed using Median Absolute Deviation so single outlier years (like COVID) don't blow up the band."
                    extra="σ = 1.4826 × median(|h − median(h)|)"
                    align="right"
                  />
                </th>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label="Floor"
                    title="Minimum Practical Floor"
                    body="A fixed lower bound on tolerance τ so tiny historical noise never triggers false Green/Red flips when a ratio has been unusually flat."
                    extra="e.g. 1.0 pp for margins · 5 days for WC"
                    align="right"
                  />
                </th>
                <th className="py-2 pr-4">
                  <ColumnTooltip
                    label={
                      <>
                        Tolerance (<span className="normal-case">τ</span>)
                      </>
                    }
                    title="Final Tolerance Band (τ)"
                    body="Half-width of the Yellow 'normal' zone around Center (B). Inside [B − τ, B + τ] is Yellow; beyond +τ is Green; below −τ is Red."
                    extra="τ = max(κ × σ, floor, 10% × |B|)"
                    align="right"
                  />
                </th>
                <th className="py-2">
                  <ColumnTooltip
                    label="Obs"
                    title="Historical Observations"
                    body="Number of audited industry years used to estimate σ (MAD). At least 5 audited years are required before a metric can be rated."
                    extra="min_history_years = 5"
                    align="right"
                  />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
              {entries.map(([id, row]) => {
                const g = METRIC_GLOSSARY[id];
                return (
                  <tr key={id} className="hover:bg-[var(--bg-canvas)]">
                    <td className="py-2.5 pr-4 font-sans">
                      <div className="group relative inline-block">
                        <span
                          tabIndex={0}
                          className="cursor-help font-semibold text-[var(--ink-primary)] underline decoration-[var(--border-strong)] decoration-dotted underline-offset-4 group-hover:text-[var(--accent)]"
                        >
                          {id}
                        </span>
                        {g && (
                          <div className="pointer-events-none invisible absolute left-0 top-full z-30 mt-2 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left opacity-0 shadow-xl transition-all group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                            <div className="text-xs font-semibold text-[var(--ink-primary)]">
                              {g.label}
                            </div>
                            <p className="mt-1 text-[11px] leading-snug text-[var(--ink-secondary)]">
                              {g.short}
                            </p>
                            <code className="mt-2 block rounded bg-[var(--bg-canvas)] px-2 py-1 font-mono text-[10px] text-[var(--ink-primary)]">
                              {g.formula}
                            </code>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 font-sans capitalize text-[var(--ink-secondary)]">{row.pillar}</td>
                    <td className="py-2.5 pr-4">
                      {row.direction === 1 ? "↑" : row.direction === -1 ? "↓" : "context"}
                    </td>
                    <td className="py-2.5 pr-4">{row.value.toFixed(2)}</td>
                    <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">{row.sigma.toFixed(3)}</td>
                    <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">{row.floor.toFixed(2)}</td>
                    <td className="py-2.5 pr-4 font-semibold text-[var(--accent)]">{row.tau.toFixed(3)}</td>
                    <td className="py-2.5 text-[var(--ink-muted)]">{row.n_obs}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Explain why the table has 13 indicators while the 4 pillars score 11 */}
      <Card
        title="Why 13 Indicators in the Table vs. 11 Scored in the 4 Pillars?"
        subtitle="The four pillar cards contain all 11 directly scored metrics. The remaining 2 rows serve special roles instead of being double-counted or mis-scored."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-200/70 text-[var(--ink-primary)]">
                  <FlaskConical className="h-3.5 w-3.5" />
                </span>
                <code className="font-mono text-xs font-semibold text-[var(--ink-primary)]">rd_sales</code>
              </div>
              <SignalBadge label="Context only · Innovation" tone="neutral" />
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Higher R&amp;D spending isn&apos;t automatically better or worse — specialty and biologics firms
              invest heavily while domestic generics spend far less. Scoring it Green or Red would penalize
              valid business models, so <code className="font-mono text-[11px]">rd_sales</code> stays{" "}
              <strong>direction = context</strong> (displayed for comparison, excluded from pillar scores).
            </p>
          </div>

          <div className="rounded-xl border border-amber-200/80 bg-[var(--signal-yellow-bg)]/45 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--signal-yellow-bg)] text-[var(--signal-yellow)]">
                  <Shield className="h-3.5 w-3.5" />
                </span>
                <code className="font-mono text-xs font-semibold text-[var(--ink-primary)]">roa</code>
              </div>
              <SignalBadge label="Guardrail & Fallback" tone="yellow" />
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Because <code className="font-mono text-[11px]">ROE = ROA × Leverage</code>, scoring both normally
              would double-count asset returns. Instead, <code className="font-mono text-[11px]">roa</code> powers
              two safety checks: (1) the <strong>Leverage Gate</strong> (if Equity Multiplier exceeds 1.5× the
              industry, ROE can only stay Green when ROA also beats the industry), and (2){" "}
              <strong>Negative/Unstable Equity Fallback</strong> (rates ROA in place of ROE when equity breaks).
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
