"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { BenchmarksResponse } from "@/lib/types";

const FY_CHOICES = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018];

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

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Benchmarks &amp; Tolerance Bands</h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Live {data.level} benchmarks · dispersion source: {data.dispersion_source} ({data.dispersion_basis} basis).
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

      <div className="flex flex-wrap gap-2">
        <SignalBadge label={`Coverage: ${(data.coverage_ratio * 100).toFixed(1)}%`} tone="green" />
        <SignalBadge label={`Status: ${data.status}`} tone={data.status === "audited" ? "green" : "yellow"} />
        <SignalBadge label={`Benchmark ID: ${data.benchmark_id}`} />
        <SignalBadge label={`Spec: ${data.provenance.method_version}`} tone="accent" />
      </div>

      <Card
        title={`FY${data.fy} Indicator Thresholds`}
        subtitle="Signal is Green if directional gap > +τ, Red if < −τ, and Yellow inside [−τ, +τ]."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="py-2 pr-4">Indicator</th>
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
              {entries.map(([id, row]) => (
                <tr key={id} className="hover:bg-[var(--bg-canvas)]">
                  <td className="py-2.5 pr-4 font-sans font-semibold text-[var(--ink-primary)]">{id}</td>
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
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
