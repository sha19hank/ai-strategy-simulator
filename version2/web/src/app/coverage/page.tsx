"use client";

import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Download,
  Globe2,
  Layers,
  Unlock,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CoverageRibbon } from "@/components/charts/CoverageRibbon";
import { Card } from "@/components/ui/Card";
import { ChartExplainDrawer } from "@/components/ui/ChartExplainDrawer";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { DataRequirementsResponse, IndustryOverview } from "@/lib/types";

interface TierMeta {
  title: string;
  level: string;
  levelTone: "green" | "accent" | "yellow" | "neutral";
  summary: string;
  unlocks: string;
  cardCls: string;
  iconCls: string;
  chipCls: string;
  icon: typeof CheckCircle2;
}

const TIER_META: Record<string, TierMeta> = {
  T0: {
    title: "Core Starter",
    level: "Required · minimum.csv",
    levelTone: "green",
    summary:
      "Just the headline income-statement and balance-sheet numbers from any annual report. Enough to run your first rating immediately.",
    unlocks: "ROE, PAT Margin, Asset Turnover & Sales Growth (3 pillars · capped ≤ Yellow).",
    cardCls: "border-teal-200/80 bg-gradient-to-b from-[#ecf9f7]/80 to-white",
    iconCls: "bg-[#ecf9f7] text-[var(--signal-green)]",
    chipCls: "border-teal-200 bg-white text-[var(--signal-green)]",
    icon: CheckCircle2,
  },
  T1: {
    title: "Balance Sheet & P&L Detail",
    level: "Recommended · full rating",
    levelTone: "accent",
    summary:
      "Adds debt, interest, working-capital items, and depreciation so the engine can check balance-sheet strength and core operations.",
    unlocks: "All 4 pillars & full Green/Yellow/Red eligibility (D/E, ICR, Current Ratio, Op Margin, Inv/Rec Days).",
    cardCls: "border-blue-200/80 bg-gradient-to-b from-[#eff4ff]/80 to-white",
    iconCls: "bg-[var(--accent-soft)] text-[var(--accent)]",
    chipCls: "border-blue-200 bg-white text-[var(--accent)]",
    icon: Layers,
  },
  T2: {
    title: "Cash Flow & R&D",
    level: "Deeper insight",
    levelTone: "accent",
    summary:
      "Adds operating cash flow and R&D spend to test whether reported profits turn into real cash and track innovation intensity.",
    unlocks: "CFO / PAT cash-conversion checks, 2-year cash-burn gate & R&D / Sales context.",
    cardCls: "border-indigo-200/80 bg-gradient-to-b from-[#eef2ff]/80 to-white",
    iconCls: "bg-indigo-100/70 text-indigo-700",
    chipCls: "border-indigo-200 bg-white text-indigo-700",
    icon: BarChart3,
  },
  T3: {
    title: "Export Context",
    level: "Optional · full.csv",
    levelTone: "neutral",
    summary:
      "Adds geographic revenue context for export-heavy Indian pharma firms. Helpful for interpreting working capital and margins.",
    unlocks: "Export-exposure context notes alongside your benchmark report.",
    cardCls: "border-slate-300/80 bg-gradient-to-b from-[#f1f5f9]/85 to-white",
    iconCls: "bg-slate-200/70 text-[var(--ink-primary)]",
    chipCls: "border-slate-300 bg-white text-[var(--ink-primary)]",
    icon: Globe2,
  },
};

export default function CoveragePage() {
  const [overview, setOverview] = useState<IndustryOverview | null>(null);
  const [reqs, setReqs] = useState<DataRequirementsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getOverview("pharma_in"), api.getDataRequirements()])
      .then(([ov, dr]) => {
        setOverview(ov);
        setReqs(dr);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ApiErrorState message={error} />;
  if (!overview || !reqs) return <LoadingSkeleton />;

  const peak = overview.coverage_ribbon.reduce(
    (best, r) => (r.count > best.count ? r : best),
    overview.coverage_ribbon[0]
  );
  const auditedCount = overview.coverage_ribbon.filter((r) => r.status === "audited").length;
  const provYears = overview.coverage_ribbon
    .filter((r) => r.status !== "audited")
    .map((r) => `FY${r.fy}`);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Data &amp; Coverage</h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            How complete each year’s industry sample is, plus how columns build up inside your upload sheet.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href={api.templateUrl("minimum")}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
          >
            <Download className="h-3.5 w-3.5" /> minimum.csv (T0)
          </a>
          <a
            href={api.templateUrl("full")}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-95"
          >
            <Download className="h-3.5 w-3.5" /> full.csv (T0–T3)
          </a>
        </div>
      </header>

      <Card
        title="Annual Corporate Sample Count"
        subtitle="Number of reporting Indian pharma firms included in each fiscal year's aggregate."
        action={
          <ChartExplainDrawer
            title="Annual Corporate Sample Count"
            takeaway={`Peak coverage was ${peak?.count ?? 0} firms in FY${peak?.fy ?? 2021}. FY2026 has only a small early-filer sample (< 50%), so it is hatched amber and blocked from ratings.`}
            howToRead={[
              "Each bar counts distinct companies aggregated in CMIE for that fiscal year.",
              "Solid teal bars = audited & reliable for benchmarks.",
              "Hatched amber bar = provisional; hover to inspect exact firm count and % of peak.",
            ]}
            watchOut={[
              "When firm count drops sharply (FY2026), raw averages shift dramatically — that's why Version 2 locks FY2026 out of ratings.",
            ]}
          />
        }
      >
        <div className="mb-3 flex flex-wrap gap-2">
          <SignalBadge
            label={`Peak: ${peak?.count ?? 0} firms (FY${peak?.fy ?? 2021})`}
            tone="green"
          />
          <SignalBadge label={`Audited years: ${auditedCount}`} tone="accent" />
          {provYears.length > 0 && (
            <SignalBadge label={`Provisional lock: ${provYears.join(", ")}`} tone="yellow" />
          )}
        </div>
        <CoverageRibbon points={overview.coverage_ribbon} />
      </Card>

      <Card
        title="The 4 Progressive Data Layers (T0–T3)"
        subtitle="Start with the core starter columns (T0) and add more columns inside the same spreadsheet whenever you have them — minimum.csv gives you T0, while full.csv combines T0 through T3 together."
      >
        <div className="space-y-5">
          {/* Simple cumulative visual bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-[11px] font-medium">
            <span className="rounded-md bg-[#ecf9f7] px-2.5 py-1 font-semibold text-[var(--signal-green)] ring-1 ring-teal-200">
              T0 Core <span className="font-normal opacity-80">(minimum.csv)</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 font-semibold text-[var(--accent)] ring-1 ring-blue-200">
              + T1 Balance Sheet
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <span className="rounded-md bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 ring-1 ring-indigo-200">
              + T2 Cash &amp; R&amp;D
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <span className="rounded-md bg-slate-100 px-2.5 py-1 font-semibold text-[var(--ink-primary)] ring-1 ring-slate-300">
              + T3 Exports <span className="font-normal opacity-75">(all = full.csv)</span>
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {Object.entries(reqs.tiers).map(([tier, fields]) => {
              const meta = TIER_META[tier];
              const Icon = meta?.icon ?? Layers;
              return (
                <div
                  key={tier}
                  className={`flex h-full flex-col justify-between rounded-xl border p-5 shadow-sm transition-shadow hover:shadow-md ${
                    meta?.cardCls ?? "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                            meta?.iconCls ?? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-[var(--ink-primary)]">
                              {tier}
                            </span>
                            <span className="text-sm font-semibold text-[var(--ink-primary)]">
                              {meta?.title ?? "Layer"}
                            </span>
                          </div>
                          <div className="text-[10px] text-[var(--ink-muted)]">
                            {fields.length} column{fields.length === 1 ? "" : "s"}
                          </div>
                        </div>
                      </div>
                      <SignalBadge label={meta?.level ?? "Optional"} tone={meta?.levelTone ?? "neutral"} />
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {meta?.summary ?? "Optional spreadsheet columns."}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[11px]">
                      {fields.map((f) => (
                        <span
                          key={f}
                          className={`rounded-md border px-2 py-0.5 font-medium ${
                            meta?.chipCls ?? "border-[var(--border-subtle)] bg-white text-[var(--ink-primary)]"
                          }`}
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>

                  {meta?.unlocks && (
                    <div className="mt-4 flex items-start gap-2 border-t border-black/5 pt-3 text-[11px] leading-snug text-[var(--ink-secondary)]">
                      <Unlock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                      <span>
                        <strong className="text-[var(--ink-primary)]">Unlocks:</strong>{" "}
                        {meta.unlocks}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200/70 bg-[var(--accent-soft)]/70 px-4 py-3 text-xs">
            <span className="text-[var(--ink-primary)]">
              Not sure which columns you have? Upload any CSV or Excel file — Data Lab automatically detects your layer and shows what gets unlocked.
            </span>
            <Link
              href="/data-lab"
              className="shrink-0 font-semibold text-[var(--accent)] hover:underline"
            >
              Open Data Lab →
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
