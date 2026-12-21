"use client";

import {
  Activity,
  ArrowRight,
  BarChart2,
  CalendarCheck,
  ChevronDown,
  ClipboardCheck,
  Compass,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { BenchmarksResponse, MethodologySpecResponse } from "@/lib/types";

const SAFETY_GATES = [
  {
    title: "Negative Equity (NW ≤ 0)",
    badge: "Forces Red",
    badgeTone: "red" as const,
    borderCls: "border-red-200/80 bg-gradient-to-b from-[#fef2f2]/55 to-white",
    effect: "Strength & Overall → Red",
    detail: "ROE falls back to ROA so dividing by negative equity never fakes a positive return.",
  },
  {
    title: "Double-Negative CFO / PAT",
    badge: "Forces Red",
    badgeTone: "red" as const,
    borderCls: "border-red-200/80 bg-gradient-to-b from-[#fef2f2]/55 to-white",
    effect: "Flagged 'loss_and_cash_burn'",
    detail: "Losing money AND burning cash turns into a fake positive when divided — we block that trap explicitly.",
  },
  {
    title: "High Leverage ROE Trap",
    badge: "Caps Yellow",
    badgeTone: "yellow" as const,
    borderCls: "border-amber-200/80 bg-gradient-to-b from-[#fef7ec]/55 to-white",
    effect: "ROE capped at Yellow",
    detail: "If Equity Multiplier > 1.5× industry AND ROA does not beat industry, ROE is tagged 'leverage-driven'.",
  },
  {
    title: "2 Years Negative CFO",
    badge: "Caps Yellow",
    badgeTone: "yellow" as const,
    borderCls: "border-amber-200/80 bg-gradient-to-b from-[#fef7ec]/55 to-white",
    effect: "Strength & Efficiency ≤ Yellow",
    detail: "Sustained operating cash burn prevents green-lighting balance-sheet or efficiency pillars.",
  },
  {
    title: "FY2026 Provisional Lock",
    badge: "Withholds",
    badgeTone: "yellow" as const,
    borderCls: "border-amber-200/80 bg-gradient-to-b from-[#fef7ec]/55 to-white",
    effect: "'Insufficient evidence'",
    detail: "With only 126 early-filer firms (20.1% coverage < 30% hard floor), FY2026 cannot rate companies.",
  },
  {
    title: "Debt-Free Interest Cover",
    badge: "Safe Flag",
    badgeTone: "accent" as const,
    borderCls: "border-blue-200/80 bg-gradient-to-b from-[#eff4ff]/55 to-white",
    effect: "Flagged 'debt_free (n/m)'",
    detail: "Zero interest expense never divides by zero or produces Infinity — emitted as clean JSON null + Green flag.",
  },
];

const CONF_CHECKS = [
  {
    code: "c₁",
    name: "Data Completeness",
    typical: "0.56 (T0) → 1.00 (full)",
    icon: ClipboardCheck,
    desc: "Share of the 4 core pillars and 11 scored indicators present in the company file.",
    example: "Uploading only 4 T0 fields drops this to ~0.56 and caps the overall signal at Yellow.",
  },
  {
    code: "c₂",
    name: "Benchmark Coverage",
    typical: "0.86 (FY25) · 0.20 (FY26)",
    icon: BarChart2,
    desc: "Share of peak reporting firms available in the industry benchmark year (628 peak).",
    example: "FY2026 falls below the 0.30 hard floor, automatically withholding any rating.",
  },
  {
    code: "c₃",
    name: "Vintage & Audit Status",
    typical: "1.00 audited · 0.70 unaudited",
    icon: CalendarCheck,
    desc: "Takes the weaker of industry filing status and your company's declared statement status.",
    example: "Draft/unaudited company statements lower this to 0.70 even against an audited sector.",
  },
  {
    code: "c₄",
    name: "Dispersion Source",
    typical: "0.60 today · 1.00 peer pool",
    icon: Activity,
    desc: "Rewards true cross-sectional peer pools over historical industry time-series variance.",
    example: "Currently 0.60 because V2 uses 9-year pharma history until peer pools reach k ≥ 10.",
  },
  {
    code: "c₅",
    name: "Reference-Class Fit",
    typical: "~0.80 – 1.00",
    icon: Compass,
    desc: "Size and business-segment similarity against the large-firm-weighted CMIE average.",
    example: "Small niche biologics firms score slightly lower than large diversified domestic players.",
  },
  {
    code: "c₆",
    name: "Robustness (Stability)",
    typical: "Avg. modal P across 4,000 draws",
    icon: Scale,
    desc: "Average probability that indicator colours stay the same when tolerance τ & coverage wiggle.",
    example: "Metrics sitting far from a boundary score near 1.00; borderline values drop closer to 0.50.",
  },
];

const CONF_BANDS = [
  {
    label: "High",
    range: "0.80 – 1.00",
    cls: "border-teal-200 bg-[var(--signal-green-bg)] text-[var(--signal-green)]",
    note: "Solid data & benchmark fit",
  },
  {
    label: "Medium",
    range: "0.55 – 0.79",
    cls: "border-amber-200 bg-[var(--signal-yellow-bg)] text-[var(--signal-yellow)]",
    note: "Usable with noted caveats",
  },
  {
    label: "Low",
    range: "0.30 – 0.54",
    cls: "border-slate-300 bg-[var(--signal-neutral-bg)] text-[var(--ink-primary)]",
    note: "Interpret cautiously",
  },
  {
    label: "Withheld",
    range: "Any cᵢ < 0.30",
    cls: "border-red-200 bg-[var(--signal-red-bg)] text-[var(--signal-red)]",
    note: "Insufficient evidence",
  },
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
  const lowerIsBetter = active?.direction === -1;
  const roeBench = bench.indicators.roe;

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

      {/* SECTION 1 — Balanced 3-Step Visual Signal Pipeline */}
      <Card
        title="1. The 3-Step Signal Rule"
        subtitle="Raw > / < cutoffs flip ratings on tiny random noise. Every indicator passes through these three equal steps first."
      >
        <div className="grid gap-4 md:grid-cols-3">
          {/* Step 1 */}
          <div className="relative flex h-full flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] font-mono text-[11px] font-bold text-white">
                  1
                </span>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Compare
                </span>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-[var(--ink-primary)]">
                Compute Directional Gap
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Subtract the industry benchmark (<code>B</code>) from your ratio (<code>x</code>).
                For lower-is-better ratios like Debt/Equity, we flip the sign so{" "}
                <strong>positive always means better</strong>.
              </p>
            </div>
            <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 font-mono text-[11px] text-[var(--ink-primary)]">
              gap = dir × (x − B)
              {roeBench && (
                <span className="mt-0.5 block text-[10px] text-[var(--ink-muted)]">
                  e.g. ROE 20.0% − {roeBench.value.toFixed(2)}% = +{(20 - roeBench.value).toFixed(2)} pp
                </span>
              )}
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white text-[var(--accent)] shadow-sm md:flex"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>

          {/* Step 2 */}
          <div className="relative flex h-full flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] font-mono text-[11px] font-bold text-white">
                  2
                </span>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Buffer
                </span>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-[var(--ink-primary)]">
                Build Tolerance Band (τ)
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                We wrap the benchmark in a noise buffer <strong>±τ</strong> using the largest of
                historical volatility (<code>κ×σ</code>), a practical floor, or{" "}
                <code>10% × |B|</code>.
              </p>
            </div>
            <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 font-mono text-[11px] text-[var(--accent)]">
              τ = max(κ×σ, floor, 10%×|B|)
              {roeBench && (
                <span className="mt-0.5 block text-[10px] text-[var(--ink-muted)]">
                  e.g. FY2025 ROE → τ = {roeBench.tau.toFixed(2)} pp
                </span>
              )}
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white text-[var(--accent)] shadow-sm md:flex"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>

          {/* Step 3 */}
          <div className="flex h-full flex-col justify-between rounded-xl border border-blue-200/80 bg-gradient-to-b from-[var(--accent-soft)]/80 to-white p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] font-mono text-[11px] font-bold text-white">
                  3
                </span>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Classify
                </span>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-[var(--ink-primary)]">
                Assign Final Signal
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Only differences that clearly beat normal sector noise earn Green or Red. Everything
                inside the buffer stays Yellow.
              </p>
            </div>
            <div className="mt-4 space-y-1.5 text-[11px] font-medium">
              <div className="flex items-center justify-between rounded-lg border border-teal-200/70 bg-[var(--signal-green-bg)] px-2.5 py-1 text-[var(--signal-green)]">
                <span>gap &gt; +τ</span>
                <span className="font-semibold">Green (+1)</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-amber-200/70 bg-[var(--signal-yellow-bg)] px-2.5 py-1 text-[var(--signal-yellow)]">
                <span>−τ ≤ gap ≤ +τ</span>
                <span className="font-semibold">Yellow (0)</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-red-200/70 bg-[var(--signal-red-bg)] px-2.5 py-1 text-[var(--signal-red)]">
                <span>gap &lt; −τ</span>
                <span className="font-semibold">Red (−1)</span>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* SECTION 2 — Interactive Tolerance Playground (direction-aware zone bar!) */}
      {active && (
        <Card
          title="2. Try It Yourself — Tolerance Band Simulator"
          subtitle="Pick any FY2025 indicator and drag the slider to watch Green / Yellow / Red flip live."
          action={
            <SignalBadge
              label={lowerIsBetter ? "Lower is better (↓)" : "Higher is better (↑)"}
              tone="neutral"
            />
          }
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

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span>
                  Company value: <strong className="font-mono">{simVal.toFixed(2)}</strong>
                </span>
                <span>
                  Directional gap:{" "}
                  <strong className="font-mono">
                    {gap >= 0 ? "+" : ""}
                    {gap.toFixed(2)}
                  </strong>
                </span>
                <SignalBadge label={simColour} tone={simTone} />
              </div>
            </div>

            {/* Visual 3-zone strip aligned to [B - 3τ, B + 3τ] */}
            <div className="space-y-1.5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full ring-1 ring-black/5">
                <div
                  className={`w-1/3 ${lowerIsBetter ? "bg-[var(--signal-green)]/35" : "bg-[var(--signal-red)]/35"}`}
                />
                <div className="w-1/3 bg-amber-400/45" />
                <div
                  className={`w-1/3 ${lowerIsBetter ? "bg-[var(--signal-red)]/35" : "bg-[var(--signal-green)]/35"}`}
                />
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
            </div>

            <div className="flex justify-between font-mono text-[10px] text-[var(--ink-muted)]">
              <span>{minVal}</span>
              <span>
                B − τ: {(active.value - active.tau).toFixed(2)} {lowerIsBetter ? "(G|Y)" : "(R|Y)"}
              </span>
              <span className="font-semibold text-[var(--ink-secondary)]">
                Benchmark B: {active.value.toFixed(2)}
              </span>
              <span>
                B + τ: {(active.value + active.tau).toFixed(2)} {lowerIsBetter ? "(Y|R)" : "(Y|G)"}
              </span>
              <span>{maxVal}</span>
            </div>
          </div>
        </Card>
      )}

      {/* SECTION 3 — Safety Gates */}
      <Card
        title="3. Safety Gates (Overrides That Protect You)"
        subtitle="Even if other ratios look strong, certain structural risks cap or override the final signal."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SAFETY_GATES.map((g) => (
            <div key={g.title} className={`rounded-xl border p-4 ${g.borderCls}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--signal-yellow)]" />
                  <span>{g.title}</span>
                </div>
                <SignalBadge label={g.badge} tone={g.badgeTone} />
              </div>
              <div className="mt-1.5 text-[11px] font-semibold text-[var(--accent)]">{g.effect}</div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--ink-secondary)]">{g.detail}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* SECTION 4 — Confidence Score (clear first-time introduction!) */}
      <Card
        title="4. Confidence Score (6 Weakest-Link Checks)"
        subtitle="This is the reliability score shown beside every company rating. Read this before interpreting High, Medium, or Low confidence."
      >
        <div className="space-y-4">
          {/* Crucial distinction callout + geometric mean formula */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-200/80 bg-[var(--accent-soft)] p-4">
            <div className="max-w-2xl space-y-1">
              <div className="text-xs font-semibold text-[var(--accent)]">
                Confidence = Reliability of Data &amp; Benchmark (NOT company health)
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                A struggling company with complete, audited statements can still have{" "}
                <strong>High confidence</strong> in its Red/Yellow signal. We multiply all 6 checks
                using a <strong>geometric mean</strong> so one weak link drags the score down
                instead of hiding behind five strong checks.
              </p>
            </div>
            <div className="rounded-lg border border-blue-200 bg-white px-3.5 py-2 font-mono text-xs font-semibold text-[var(--accent)] shadow-sm">
              C = (c₁ · c₂ · c₃ · c₄ · c₅ · c₆)<sup>1/6</sup>
            </div>
          </div>

          {/* Official Confidence label bands */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {CONF_BANDS.map((b) => (
              <div key={b.label} className={`rounded-lg border px-3 py-2 text-xs ${b.cls}`}>
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span>{b.label}</span>
                  <span className="font-mono text-[10px]">{b.range}</span>
                </div>
                <div className="mt-0.5 text-[10px] opacity-85">{b.note}</div>
              </div>
            ))}
          </div>

          {/* Detailed 6-check grid */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CONF_CHECKS.map((chk) => {
              const Icon = chk.icon;
              return (
                <div
                  key={chk.code}
                  className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 transition-colors hover:border-[var(--border-strong)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--signal-green-bg)] text-[var(--signal-green)]">
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <span className="text-xs font-semibold text-[var(--ink-primary)]">
                          {chk.name}
                        </span>
                      </div>
                      <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)] ring-1 ring-black/5">
                        {chk.code}
                      </span>
                    </div>
                    <p className="mt-2.5 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                      {chk.desc}
                    </p>
                  </div>
                  <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--ink-primary)]">
                      <ShieldCheck className="h-3 w-3 shrink-0 text-[var(--signal-green)]" />
                      <span className="font-mono">{chk.typical}</span>
                    </div>
                    <p className="text-[10px] leading-snug text-[var(--ink-muted)]">{chk.example}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* SECTION 5 — Collapsible Technical Fingerprints (untouched) */}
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
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  rating_spec_{spec.version}.yaml SHA-256
                </dt>
                <dd className="mt-1 break-all">{spec.spec_hash}</dd>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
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
