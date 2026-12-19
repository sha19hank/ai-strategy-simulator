"use client";

import { useEffect, useState } from "react";
import { BoundedHhiChart } from "@/components/charts/BoundedHhiChart";
import { CoverageRibbon } from "@/components/charts/CoverageRibbon";
import { LmdiWaterfall } from "@/components/charts/LmdiWaterfall";
import { EvidenceDrawer } from "@/components/EvidenceDrawer";
import { Card } from "@/components/ui/Card";
import { KpiTile } from "@/components/ui/KpiTile";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { IndustryOverview } from "@/lib/types";

export default function OverviewPage() {
  const [data, setData] = useState<IndustryOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getOverview("pharma_in").then(setData).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ApiErrorState message={error} />;
  if (!data) return <LoadingSkeleton />;

  const h = data.headline_signals;
  const lmdi = data.lmdi_3f_closing;
  const row0 = data.series.find((r) => r.fy === lmdi.y0);
  const row1 = data.series.find((r) => r.fy === lmdi.y1);
  const latestHhi = data.bounded_hhi[data.bounded_hhi.length - 1];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
              {data.display_name}
            </h1>
            <SignalBadge label={`FY${data.headline_fy} audited`} tone="green" />
            <SignalBadge
              label={data.cmie_display_mode}
              tone={data.cmie_display_mode === "full" ? "accent" : "neutral"}
            />
          </div>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Aggregate corporate benchmarks computed directly from raw CMIE sums (formula parity).
          </p>
        </div>
        <EvidenceDrawer overview={data} />
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiTile
          label="Return on Equity"
          value={h.roe != null ? `${h.roe.toFixed(2)}%` : "n/a"}
          hint={`Basis: ${h.basis} · CMIE ref ${h.cmie_roe_target?.toFixed(2) ?? "n/a"}%`}
          badge={`FY${data.headline_fy}`}
        />
        <KpiTile
          label="Operating Margin"
          value={h.op_margin != null ? `${h.op_margin.toFixed(2)}%` : "n/a"}
          hint="Excl. other income & exceptionals"
          badge="Core"
        />
        <KpiTile
          label="PAT Margin"
          value={h.pm != null ? `${h.pm.toFixed(2)}%` : "n/a"}
          hint={`Asset turnover: ${h.at?.toFixed(2) ?? "n/a"}x`}
          badge="DuPont"
        />
        <KpiTile
          label="Debt / Equity"
          value={h.de != null ? `${h.de.toFixed(2)}x` : "n/a"}
          hint={`ICR: ${h.icr?.toFixed(1) ?? "n/a"}x · Current: ${h.current_ratio?.toFixed(2) ?? "n/a"}x`}
          badge="Strength"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title={`LMDI 3-Factor ROE Bridge (FY${lmdi.y0} → FY${lmdi.y1})`}
          subtitle="Closing basis for like-for-like comparability; components sum exactly to ΔROE."
        >
          {lmdi.components_pp && row0?.roe != null && row1?.roe != null ? (
            <LmdiWaterfall
              y0={lmdi.y0}
              y1={lmdi.y1}
              roe0={row0.roe}
              roe1={row1.roe}
              atPp={lmdi.components_pp.at}
              pmPp={lmdi.components_pp.pm}
              emPp={lmdi.components_pp.em}
            />
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">Insufficient positive ROE years for LMDI.</p>
          )}
        </Card>

        <Card
          title="Bounded Market Concentration (HHI)"
          subtitle={
            latestHhi
              ? `FY${latestHhi.fy}: ${latestHhi.hhi_lower.toFixed(0)}–${latestHhi.hhi_upper.toFixed(0)} (fragmented vs 1,500 threshold)`
              : "0–10,000 scale using largest-firm upper bound."
          }
        >
          <BoundedHhiChart points={data.bounded_hhi} />
        </Card>
      </div>

      <Card
        title="Coverage & Provisional FY2026 Lock"
        subtitle="Hatched amber bars indicate coverage < 50% — excluded from ratings and like-for-like comparisons."
      >
        <CoverageRibbon points={data.coverage_ribbon} />
      </Card>

      <Card
        title="Structural Regime Breaks"
        subtitle="Annotated context — never artificially adjusted away."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.regime_breaks.map((rb) => (
            <div
              key={rb.code}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5"
            >
              <div className="flex items-center gap-2">
                <SignalBadge label={`FY${rb.fy}`} tone="neutral" />
                <span className="text-xs font-semibold text-[var(--ink-primary)]">{rb.label}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">{rb.note}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
