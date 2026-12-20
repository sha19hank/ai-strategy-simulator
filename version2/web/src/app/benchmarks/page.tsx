"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import { METRIC_GLOSSARY } from "@/lib/glossary";
import type { BenchmarksResponse } from "@/lib/types";

const FY_CHOICES = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018];

const PILLAR_INFO = [
  { name: "Profitability", note: "Earning power from equity and sales", items: "roe · pm · op_margin" },
  { name: "Growth", note: "Matched-sample revenue expansion", items: "sales_growth" },
  { name: "Strength", note: "Leverage & liquidity safety buffers", items: "de · icr · current_ratio" },
  { name: "Efficiency", note: "Asset turns, cash & working capital", items: "at · cfo_pat · inv_days · rec_days" },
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
            Hover over any indicator name to see what it measures and its exact formula.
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
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--signal-green-bg)] px-2.5 py-0.5 text-[var(--signal-green)] border border-teal-200/70">
            Green if gap &gt; +τ
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--signal-yellow-bg)] px-2.5 py-0.5 text-[var(--signal-yellow)] border border-amber-200/70">
            Yellow inside [−τ, +τ]
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--signal-red-bg)] px-2.5 py-0.5 text-[var(--signal-red)] border border-red-200/70">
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

      {/* Compact 4-Pillar Guide */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PILLAR_INFO.map((p) => (
          <div
            key={p.name}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
          >
            <div className="text-xs font-semibold text-[var(--ink-primary)]">{p.name}</div>
            <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">{p.note}</p>
            <code className="mt-2 block font-mono text-[10px] text-[var(--ink-muted)]">
              {p.items}
            </code>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <SignalBadge label={`Coverage: ${(data.coverage_ratio * 100).toFixed(1)}%`} tone="green" />
        <SignalBadge label={`Status: ${data.status}`} tone={data.status === "audited" ? "green" : "yellow"} />
        <SignalBadge label={`Dispersion: ${data.dispersion_basis} basis`} />
        <SignalBadge label={`Rules: ${data.provenance.method_version}`} tone="accent" />
      </div>

      <Card
        title={`FY${data.fy} Indicator Thresholds`}
        subtitle="Hover or focus any indicator ID to view its plain-English definition and formula."
      >
        <div className="overflow-visible">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="py-2 pr-4">Indicator (hover)</th>
                <th className="py-2 pr-4">Pillar</th>
                <th className="py-2 pr-4">Dir</th>
                <th className="py-2 pr-4">Center (B)</th>
                <th className="py-2 pr-4">σ (MAD)</th>
                <th className="py-2 pr-4">Floor</th>
                <th className="py-2 pr-4">Tolerance (τ)</th>
                <th className="py-2">Obs</th>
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
    </div>
  );
}
