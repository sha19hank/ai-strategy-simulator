"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { CoverageRibbon } from "@/components/charts/CoverageRibbon";
import { Card } from "@/components/ui/Card";
import { ChartExplainDrawer } from "@/components/ui/ChartExplainDrawer";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { DataRequirementsResponse, IndustryOverview } from "@/lib/types";

const TIER_NOTES: Record<string, string> = {
  T0: "Core minimum (matches minimum.csv) — enough for 3 pillars and a partial rating.",
  T1: "Balance sheet & P&L detail — unlocks Financial Strength, Operating Margin & 5-factor DuPont.",
  T2: "Cash flow & costs — unlocks Cash Conversion (CFO/PAT), R&D intensity & cost bridge.",
  T3: "Optional export exposure context (included in full.csv).",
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

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Data &amp; Coverage</h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            How complete each year’s industry sample is, plus the 4 progressive data layers for uploads.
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
        <CoverageRibbon points={overview.coverage_ribbon} />
      </Card>

      <Card
        title="The 4 Progressive Data Layers (T0–T3)"
        subtitle="These are NOT 4 separate file formats — they are optional column layers inside ONE spreadsheet. minimum.csv = T0 only; full.csv = T0 + T1 + T2 + T3 combined."
      >
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(reqs.tiers).map(([tier, fields]) => (
            <div key={tier} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <div className="mb-1.5 flex items-center gap-2">
                <SignalBadge label={tier} tone={tier === "T0" ? "green" : "accent"} />
                <span className="text-xs font-medium text-[var(--ink-secondary)]">
                  {fields.length} field(s)
                </span>
              </div>
              <p className="mb-3 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                {TIER_NOTES[tier] ?? "Optional layer."}
              </p>
              <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                {fields.map((f) => (
                  <span
                    key={f}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--ink-primary)]"
                  >
                    {f}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
