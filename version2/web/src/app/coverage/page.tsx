"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { CoverageRibbon } from "@/components/charts/CoverageRibbon";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { DataRequirementsResponse, IndustryOverview } from "@/lib/types";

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

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Data &amp; Coverage</h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Panel completeness across FY2017–FY2026 and canonical upload templates.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href={api.templateUrl("minimum")}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
          >
            <Download className="h-3.5 w-3.5" /> minimum.csv
          </a>
          <a
            href={api.templateUrl("full")}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-95"
          >
            <Download className="h-3.5 w-3.5" /> full.csv
          </a>
        </div>
      </header>

      <Card
        title="Annual Corporate Sample Count"
        subtitle="Provisional years (hatched amber) have coverage < 50% and are never used to rate companies."
      >
        <CoverageRibbon points={overview.coverage_ribbon} />
      </Card>

      <Card title="Canonical Evidence Tiers (T0–T3)">
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(reqs.tiers).map(([tier, fields]) => (
            <div key={tier} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <div className="mb-2 flex items-center gap-2">
                <SignalBadge label={tier} tone={tier === "T0" ? "green" : "accent"} />
                <span className="text-xs font-medium text-[var(--ink-secondary)]">
                  {fields.length} fields
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                {fields.map((f) => (
                  <span key={f} className="rounded bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--ink-primary)] border border-[var(--border-subtle)]">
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
