"use client";

import {
  Building2,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  Globe2,
  Layers,
  Lock,
  Pill,
  ShieldCheck,
  TestTube2,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { PeersPreviewResponse } from "@/lib/types";

interface SegmentDetail {
  icon: typeof Pill;
  tint: string;
  examples: string;
  whyWeight: string;
  watchOut: string;
}

const SEGMENT_DETAILS: Record<string, SegmentDetail> = {
  formulations_domestic: {
    icon: Pill,
    tint: "bg-[#ecf9f7] text-[var(--signal-green)]",
    examples: "Branded prescription tablets, syrups, and OTC generics sold mainly inside India.",
    whyWeight:
      "Most Indian Pharma revenue in the audited sector aggregate comes from domestic formulations, so this group matches the baseline closely (1.00).",
    watchOut:
      "Usually posts steadier cash collection and lower receivable days than US/EU export peers.",
  },
  formulations_export: {
    icon: Globe2,
    tint: "bg-[var(--accent-soft)] text-[var(--accent)]",
    examples: "Generic drugs exported to regulated markets (US, EU) and semi-regulated regions.",
    whyWeight:
      "Export pricing cycles, FDA compliance costs, and currency swings differ from the domestic-heavy sector average, so fit starts slightly lower (0.85).",
    watchOut:
      "Expect higher inventory and receivable days compared to purely domestic firms.",
  },
  api: {
    icon: FlaskConical,
    tint: "bg-[var(--signal-yellow-bg)] text-[var(--signal-yellow)]",
    examples: "Bulk-drug makers supplying raw active ingredients and chemical intermediates.",
    whyWeight:
      "API plants are more capital-intensive and exposed to chemical commodity cycles than branded formulations, so fit is adjusted down slightly (0.85).",
    watchOut:
      "Asset turnover tends to be lower and working capital swings wider than finished-dose brands.",
  },
  cdmo_cro: {
    icon: TestTube2,
    tint: "bg-indigo-100/70 text-indigo-700",
    examples: "Contract research labs and outsourced manufacturing partners serving global pharma.",
    whyWeight:
      "Project-based contracts and client-funded capex produce different margin shapes than product-selling pharma firms (0.85).",
    watchOut:
      "Revenue growth can jump in lumpy waves as commercial drug batches scale up.",
  },
  biologics: {
    icon: Building2,
    tint: "bg-purple-100/70 text-purple-700",
    examples: "Vaccines, biosimilars, and complex biologics with long clinical development timelines.",
    whyWeight:
      "Much heavier upfront R&D and specialized facilities make biologics structurally distinct from the broader generics average (0.85).",
    watchOut:
      "R&D intensity (% of sales) is naturally far higher — always interpret it alongside pipeline stage.",
  },
  mixed: {
    icon: Layers,
    tint: "bg-slate-200/70 text-[var(--ink-primary)]",
    examples: "Integrated large pharma companies blending domestic brands, exports, and APIs.",
    whyWeight:
      "Diversified business mix mirrors the overall audited Indian Pharma corporate aggregate most directly (1.00).",
    watchOut:
      "Segment-level strengths can offset each other inside consolidated numbers.",
  },
};

export default function PeersPage() {
  const [data, setData] = useState<PeersPreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedSeg, setSelectedSeg] = useState<string | null>(null);

  useEffect(() => {
    api.getPeersPreview().then(setData).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ApiErrorState message={error} />;
  if (!data) return <LoadingSkeleton />;

  const activeGroup = selectedSeg ? data.groups.find((g) => g.segment === selectedSeg) ?? null : null;
  const activeDetail = selectedSeg ? SEGMENT_DETAILS[selectedSeg] : null;

  const levels = [
    {
      code: "L0",
      title: "Whole Sector Baseline",
      status: "Live",
      tone: "green" as const,
      cardCls: "border-teal-200/80 bg-gradient-to-b from-[#ecf9f7]/75 to-white",
      desc: "Combines every reporting Indian pharma company into one raw annual total.",
    },
    {
      code: "L1",
      title: "Audited Sector Benchmark",
      status: "Active in /rate",
      tone: "accent" as const,
      cardCls: "border-blue-200/80 bg-gradient-to-b from-[#eff4ff]/85 to-white",
      desc: "Applies tolerance bands (±τ) and locks incomplete years like FY2026. Powers all ratings today.",
    },
    {
      code: "L2",
      title: "Curated Peer Groups",
      status: data.l2_enabled ? "Live" : "Coming soon",
      tone: data.l2_enabled ? ("green" as const) : ("yellow" as const),
      cardCls: "border-amber-200/75 bg-gradient-to-b from-[#fef7ec]/65 to-white",
      desc: `Compares you only to hand-picked firms in your same segment. Requires ≥ ${data.min_peers_band_with_warning} peers (full rating at ≥ ${data.min_peers_full_rating}).`,
    },
    {
      code: "L3",
      title: "Anonymous Community Pool",
      status: data.l3_enabled ? "Enabled" : "Off by default",
      tone: data.l3_enabled ? ("accent" as const) : ("neutral" as const),
      cardCls: "border-slate-300/80 bg-gradient-to-b from-[#f1f5f9]/75 to-white",
      desc: `Optional future pool of opted-in companies. Blocked below ${data.l3_k_min} companies so no firm can be identified.`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Clear, jargon-free introduction */}
      <header className="card-surface p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Peer Comparisons
          </h1>
          <SignalBadge label="Sector benchmark: Live" tone="green" />
          <SignalBadge
            label={data.l2_enabled ? "Curated peers: Live" : "Curated peers: Planned"}
            tone={data.l2_enabled ? "green" : "yellow"}
          />
          <SignalBadge
            label={data.l3_enabled ? "Community pool: On" : "Community pool: Off"}
            tone={data.l3_enabled ? "accent" : "neutral"}
          />
        </div>
        <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          This page previews how Version 2 chooses the fairest group of companies to compare yours
          against. Right now, individual peer datasets are not loaded yet — so every company rating
          automatically compares against the <strong>audited Indian Pharma sector as a whole</strong>.
          When closer peer groups are added later, they will appear right here under the safety and
          privacy rules below.
        </p>
      </header>

      {/* 4-Card L0–L3 Comparison Ladder */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
            How Comparison Groups Work (L0–L3)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Four levels of how narrow your comparison group is — starting from the whole industry
            and zooming in toward companies most like yours.
          </p>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {levels.map((lv) => (
            <div
              key={lv.code}
              className={`flex h-full flex-col justify-between rounded-xl border p-4 shadow-sm ${lv.cardCls}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                    {lv.code}
                  </span>
                  <SignalBadge label={lv.status} tone={lv.tone} />
                </div>
                <div className="mt-2.5 text-sm font-semibold text-[var(--ink-primary)]">
                  {lv.title}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {lv.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6 Clickable Planned Segment Cards */}
      <Card
        title="Planned Pharma Peer Segments"
        subtitle="Click any segment card to see what businesses belong in it, how its fit score works, and what happens when you rate a company in that group today."
      >
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {data.groups.map((g) => {
            const detail = SEGMENT_DETAILS[g.segment];
            const Icon = detail?.icon ?? Building2;
            const fitPct = Math.round(g.segment_match_weight * 100);
            return (
              <button
                key={g.segment}
                type="button"
                onClick={() => setSelectedSeg(g.segment)}
                className="group flex h-full flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-left transition-all hover:border-[var(--accent)] hover:bg-white hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          detail?.tint ?? "bg-[var(--accent-soft)] text-[var(--accent)]"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)]">
                          {g.label}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--ink-muted)]">
                          {g.segment}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {g.description}
                  </p>
                </div>

                <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--ink-muted)]">Similarity to sector baseline</span>
                    <span className="font-mono font-semibold text-[var(--accent)]">
                      {g.segment_match_weight.toFixed(2)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      style={{ width: `${fitPct}%` }}
                      className="h-full rounded-full bg-[var(--accent)]/85"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-0.5 text-[10px] text-[var(--ink-muted)]">
                    <span>{g.peer_count} peer firms loaded</span>
                    <span className="font-medium text-[var(--accent)]">Click to explain →</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Plain-English Rules Section */}
      <Card
        title="Fairness & Privacy Safeguards"
        subtitle="Simple rules that keep future peer comparisons honest, stable, and anonymous."
      >
        <div className="grid gap-4 text-xs sm:grid-cols-2">
          <div className="rounded-xl border border-amber-200/75 bg-gradient-to-b from-[#fef7ec]/60 to-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                <Users className="h-4 w-4 text-[var(--signal-yellow)]" />
                Curated Peer Rules (L2)
              </div>
              <SignalBadge label="Sample size guard" tone="yellow" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Small groups can easily be skewed by one unusual company. We only turn on peer
              comparisons once a segment has enough real peers:
            </p>
            <ul className="mt-3 space-y-2 text-[var(--ink-secondary)]">
              <li className="flex items-center justify-between rounded-lg border border-black/5 bg-white px-3 py-1.5">
                <span>Full peer rating</span>
                <strong className="font-mono text-[var(--ink-primary)]">≥ {data.min_peers_full_rating} peers</strong>
              </li>
              <li className="flex items-center justify-between rounded-lg border border-black/5 bg-white px-3 py-1.5">
                <span>Peer band (with caution label)</span>
                <strong className="font-mono text-[var(--ink-primary)]">
                  {data.min_peers_band_with_warning}–{data.min_peers_full_rating - 1} peers
                </strong>
              </li>
              <li className="flex items-center justify-between rounded-lg border border-black/5 bg-white px-3 py-1.5">
                <span>Fall back to whole sector (L1)</span>
                <strong className="font-mono text-[var(--ink-primary)]">&lt; {data.min_peers_band_with_warning} peers</strong>
              </li>
              <li className="flex items-center justify-between rounded-lg border border-black/5 bg-white px-3 py-1.5">
                <span>Extreme outlier trimming (peer rows only)</span>
                <strong className="font-mono text-[var(--ink-primary)]">
                  {data.winsorize_quantiles.map((q) => `${q * 100}%`).join(" / ")}
                </strong>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-gradient-to-b from-[#eff4ff]/65 to-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                <Lock className="h-4 w-4 text-[var(--accent)]" />
                Community Privacy Rules (L3)
              </div>
              <SignalBadge label="Off by default" tone="neutral" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Uploaded company statements are <strong>never</strong> shared with other users by
              default. If an optional community benchmark is turned on later, strict anonymity locks
              protect every contributor:
            </p>
            <ul className="mt-3 space-y-2 text-[var(--ink-secondary)]">
              <li className="flex items-center justify-between rounded-lg border border-black/5 bg-white px-3 py-1.5">
                <span>Minimum companies per bucket</span>
                <strong className="font-mono text-[var(--ink-primary)]">≥ {data.l3_k_min} companies</strong>
              </li>
              <li className="flex items-center justify-between rounded-lg border border-black/5 bg-white px-3 py-1.5">
                <span>Consent required</span>
                <strong className="text-[var(--signal-green)]">Explicit opt-in only</strong>
              </li>
              <li className="flex items-center justify-between rounded-lg border border-black/5 bg-white px-3 py-1.5">
                <span>Individual company data shown?</span>
                <strong className="text-[var(--ink-primary)]">Never (aggregates only)</strong>
              </li>
              <li className="flex items-center justify-between rounded-lg border border-black/5 bg-white px-3 py-1.5">
                <span>Current status</span>
                <strong className="text-[var(--ink-muted)]">Dormant (disabled)</strong>
              </li>
            </ul>
          </div>
        </div>

        <details className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-[11px] text-[var(--ink-muted)]">
          <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
            <span>Technical configuration fingerprint (peer_groups.yaml)</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </summary>
          <div className="mt-2 font-mono text-[10px]">
            spec_hash: {data.peer_groups_hash}
          </div>
        </details>
      </Card>

      {/* Click-to-Explain Segment Drawer */}
      {activeGroup && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/20 backdrop-blur-[1px]"
          onClick={() => setSelectedSeg(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                    {activeGroup.label}
                  </h3>
                  <SignalBadge label={`Fit ${activeGroup.segment_match_weight.toFixed(2)}`} tone="accent" />
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
                  {activeGroup.segment} · {activeGroup.peer_count} peers loaded
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSeg(null)}
                className="rounded-lg p-1 hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex-1 space-y-4 overflow-y-auto text-xs leading-relaxed">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  What belongs in this group?
                </div>
                <p className="mt-1 text-[var(--ink-primary)]">
                  {activeDetail?.examples ?? activeGroup.description}
                </p>
              </div>

              <div className="rounded-xl border border-blue-200/80 bg-[var(--accent-soft)] p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Why is the fit score {activeGroup.segment_match_weight.toFixed(2)}?
                </div>
                <p className="mt-1 text-[var(--ink-secondary)]">
                  {activeDetail?.whyWeight ??
                    "Weights how closely this segment's typical margins and capital mix match the overall Indian Pharma benchmark."}
                </p>
              </div>

              <div className="rounded-xl border border-amber-200/80 bg-[var(--signal-yellow-bg)] p-3.5">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--signal-yellow)]">
                  <ShieldCheck className="h-3.5 w-3.5" /> Today in /rate
                </div>
                <p className="mt-1 text-[var(--ink-secondary)]">
                  Because {activeGroup.peer_count} peer firms are loaded right now, any company tagged{" "}
                  <strong>{activeGroup.label}</strong> is automatically compared against the audited
                  Indian Pharma sector baseline (L1) and its confidence score reflects the{" "}
                  {activeGroup.segment_match_weight.toFixed(2)} segment fit.
                </p>
              </div>

              {activeDetail?.watchOut && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    What to keep in mind
                  </div>
                  <p className="mt-1 text-[var(--ink-secondary)]">{activeDetail.watchOut}</p>
                </div>
              )}

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-[var(--ink-secondary)]">
                <strong>To unlock L2 peer ratings:</strong> add at least{" "}
                <strong>{data.min_peers_band_with_warning}</strong> peer companies for a warning band
                or <strong>{data.min_peers_full_rating}</strong> for a full peer benchmark.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
