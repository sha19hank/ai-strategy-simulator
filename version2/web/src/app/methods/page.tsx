"use client";

import { ArrowRight, ChevronDown, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { BenchmarksResponse, MethodologySpecResponse } from "@/lib/types";

const SAFETY_GATES = [
  {
    title: "Negative Equity (NW ≤ 0)",
    effect: "Forces Strength & Overall → Red",
    detail: "ROE falls back to ROA so dividing by negative equity never fakes a positive return.",
  },
  {
    title: "High Leverage ROE Trap",
    effect: "Caps ROE at Yellow",
    detail: "If Equity Multiplier > 1.5× industry AND ROA does not beat industry, ROE is tagged 'leverage-driven'.",
  },
  {
    title: "2 Years Negative CFO",
    effect: "Caps Strength & Efficiency at Yellow",
    detail: "Sustained operating cash burn prevents green-lighting balance-sheet or efficiency pillars.",
  },
  {
    title: "Double-Negative CFO / PAT",
    effect: "Flagged Red ('loss_and_cash_burn')",
    detail: "Losing money AND burning cash produces a mathematical positive when divided — we block that trap explicitly.",
  },
  {
    title: "Debt-Free Interest Cover",
    effect: "JSON-safe 'debt_free' flag",
    detail: "Zero interest expense never divides by zero or produces Infinity.",
  },
  {
    title: "FY2026 Provisional Lock",
    effect: "Withholds rating ('Insufficient evidence')",
    detail: "With only 126 early-filer firms (20.1% coverage < 30% hard floor), FY2026 cannot rate companies.",
  },
];

const CONF_CHECKS = [
  ["Completeness", "How many of the 4 pillars and 11 scored indicators you supplied."],
  ["Benchmark Coverage", "Share of peak reporting firms available in the benchmark year (628 peak)."],
  ["Vintage", "Lower of industry audit status and your statement status (unaudited = 0.70)."],
  ["Dispersion Source", "Industry time-series spread (0.60 today) vs future peer pool (1.00)."],
  ["Reference-Class Fit", "Size & segment match against the large-firm-weighted CMIE average."],
  ["Robustness", "Average Monte-Carlo stability (how rarely signals flip under ±τ wiggles)."],
];

export default function MethodsPage() {
  const [spec, setSpec] = useState<MethodologySpecResponse | null>(null);
  const [bench, setBench] = useState<BenchmarksResponse | null>(null);
  const [simId, setSimId] = useState("roe");
  const [simVal, setSimVal] = useState(20.0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getMethodologySpec("0.2.0"), api.getBenchmarks(2025, "pharma_in")])
      .then(([sp, bm]) => {
        setSpec(sp);
        setBench(bm);
        if (bm.indicators.roe) setSimVal(Number((bm.indicators.roe.value + bm.indicators.roe.tau * 1.4).toFixed(2)));
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ApiErrorState message={error} />;
  if (!spec || !bench) return <LoadingSkeleton />;

  const simOptions = Object.entries(bench.indicators).filter(([, row]) => row.direction !== 0);
  const active = bench.indicators[simId] ?? bench.indicators.roe;
  const minVal = active ? Number((active.value - active.tau * 3).toFixed(2)) : 0;
  const maxVal = active ? Number((active.value + active.tau * 3).toFixed(2)) : 30;
  const step = active ? Number(Math.max(0.01, (maxVal - minVal) / 120).toFixed(2)) : 0.1;
  const gap = active ? active.direction * (simVal - active.value) : 0;
  const simColour = active ? (gap > active.tau ? "Green" : gap < -active.tau ? "Red" : "Yellow") : "Yellow";
  const simTone = simColour === "Green" ? "green" : simColour === "Red" ? "red" : "yellow";

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">How Rating Works (Methods)</h1>
          <SignalBadge label={`Spec v${spec.version}`} tone="accent" />
        </div>
        <p className="mt-1 max-w-2xl text-sm text-[var(--ink-muted)]">
          Everything needed to understand how Version 2 turns raw financial ratios into fair Green,
          Yellow, or Red benchmark signals — zero black-box guesses.
        </p>
      </header>

      {/* 3-Step Visual Signal Pipeline */}
      <Card title="1. The 3-Step Signal Rule" subtitle="Tiny random differences shouldn't flip a rating from Green to Red.">
        <div className="grid items-center gap-3 md:grid-cols-7">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 md:col-span-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Step 1</div>
            <div className="mt-1 text-sm font-semibold">Compute Gap</div>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Compare your ratio (<code>x</code>) to the industry benchmark (<code>B</code>). Positive always means better.
            </p>
          </div>
          <div className="hidden justify-center text-[var(--ink-muted)] md:flex">
            <ArrowRight className="h-4 w-4" />
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 md:col-span-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Step 2</div>
            <div className="mt-1 text-sm font-semibold">Add Tolerance Buffer (τ)</div>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              <code>τ = max(κ×σ, floor, 10%×|B|)</code> — ignores normal year-to-year noise.
            </p>
          </div>
          <div className="hidden justify-center text-[var(--ink-muted)] md:flex">
            <ArrowRight className="h-4 w-4" />
          </div>
          <div className="rounded-xl border border-blue-200/70 bg-[var(--accent-soft)] p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">Step 3</div>
            <div className="mt-1 text-sm font-semibold">Assign Signal</div>
            <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
              &gt;+τ Green · within ±τ Yellow · &lt;−τ Red
            </p>
          </div>
        </div>
      </Card>

      {/* Interactive Tolerance Playground */}
      {active && (
        <Card
          title="2. Try It Yourself — Tolerance Band Simulator"
          subtitle="Pick any FY2025 indicator and drag the slider to watch Green / Yellow / Red flip live."
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <select
                value={simId}
                onChange={(e) => {
                  const next = e.target.value;
                  setSimId(next);
                  const row = bench.indicators[next];
                  if (row) setSimVal(Number(row.value.toFixed(2)));
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs"
              >
                {simOptions.map(([id]) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-3 text-xs">
                <span>
                  Company value: <strong className="font-mono">{simVal.toFixed(2)}</strong>
                </span>
                <span>
                  Gap: <strong className="font-mono">{gap >= 0 ? "+" : ""}{gap.toFixed(2)}</strong>
                </span>
                <SignalBadge label={simColour} tone={simTone} />
              </div>
            </div>

            <input
              type="range"
              min={minVal}
              max={maxVal}
              step={step}
              value={simVal}
              onChange={(e) => setSimVal(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />

            <div className="flex justify-between font-mono text-[10px] text-[var(--ink-muted)]">
              <span>{minVal}</span>
              <span>−τ: {(active.value - active.tau).toFixed(2)}</span>
              <span>Benchmark B: {active.value.toFixed(2)}</span>
              <span>+τ: {(active.value + active.tau).toFixed(2)}</span>
              <span>{maxVal}</span>
            </div>
          </div>
        </Card>
      )}

      {/* Safety Gates */}
      <Card
        title="3. Safety Gates (Overrides That Protect You)"
        subtitle="Even if other ratios look strong, certain risks cap or override the final signal."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SAFETY_GATES.map((g) => (
            <div key={g.title} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                <ShieldAlert className="h-3.5 w-3.5 text-[var(--signal-yellow)]" />
                {g.title}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-[var(--accent)]">{g.effect}</div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--ink-secondary)]">{g.detail}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Confidence Score */}
      <Card
        title="4. Confidence Score (6 Weakest-Link Checks)"
        subtitle="Combined with a geometric mean — so one weak link pulls confidence down instead of hiding behind 5 strong ones. Any score < 0.30 withholds the overall rating."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CONF_CHECKS.map(([name, desc]) => (
            <div key={name} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--signal-green)]" />
                {name}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">{desc}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Collapsible Technical Fingerprints — explained WHY they exist! */}
      <Card
        title="5. Reproducibility & Tamper-Proof Rule Checksums"
        subtitle="Why do we keep SHA-256 fingerprints? Like a checksum on a published scientific paper, they let any two analysts prove they ran the exact same rating thresholds and formulas — nothing silently changed."
      >
        <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-[var(--ink-secondary)]">
            <span>Show technical YAML spec &amp; SHA-256 hashes ({spec.metric_count} metrics)</span>
            <ChevronDown className="h-4 w-4" />
          </summary>
          <div className="mt-4 space-y-4">
            <dl className="grid gap-3 font-mono text-[11px] sm:grid-cols-2">
              <div className="rounded-lg bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  rating_spec_{spec.version}.yaml SHA-256
                </dt>
                <dd className="mt-1 break-all">{spec.spec_hash}</dd>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface)] p-3 border border-[var(--border-subtle)]">
                <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  metric_registry.yaml SHA-256
                </dt>
                <dd className="mt-1 break-all">{spec.metric_registry_hash}</dd>
              </div>
            </dl>
            <pre className="max-h-96 overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 font-mono text-[10px] leading-relaxed">
              {JSON.stringify(spec.spec, null, 2)}
            </pre>
          </div>
        </details>
      </Card>
    </div>
  );
}
