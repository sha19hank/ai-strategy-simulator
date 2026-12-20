"use client";

import { useEffect, useState } from "react";
import { BoundedHhiChart } from "@/components/charts/BoundedHhiChart";
import { CoverageRibbon } from "@/components/charts/CoverageRibbon";
import { LmdiWaterfall } from "@/components/charts/LmdiWaterfall";
import { EvidenceDrawer } from "@/components/EvidenceDrawer";
import { Card } from "@/components/ui/Card";
import { ChartExplainDrawer } from "@/components/ui/ChartExplainDrawer";
import { InteractiveKpiCard } from "@/components/ui/InteractiveKpiCard";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import { METRIC_GLOSSARY } from "@/lib/glossary";
import type { IndustryOverview } from "@/lib/types";

const BREAK_META: Record<string, { category: string; dot: string }> = {
  GST_ROLLOUT: { category: "Policy", dot: "bg-indigo-500" },
  CORP_TAX_CUT: { category: "Tax", dot: "bg-teal-600" },
  COVID_SURGE: { category: "Macro", dot: "bg-amber-500" },
  SECTOR_TROUGH: { category: "Cycle", dot: "bg-rose-500" },
  TREASURY_DRIFT: { category: "Balance Sheet", dot: "bg-slate-600" },
};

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
  const latestCov = data.coverage_ribbon[data.coverage_ribbon.length - 1];

  const lmdiTakeaway = lmdi.components_pp
    ? `From FY${lmdi.y0} to FY${lmdi.y1}, sector ROE changed by ${lmdi.components_pp.total >= 0 ? "+" : ""}${lmdi.components_pp.total.toFixed(2)} pp — driven by PAT Margin (${lmdi.components_pp.pm >= 0 ? "+" : ""}${lmdi.components_pp.pm.toFixed(2)} pp), Asset Turnover (${lmdi.components_pp.at >= 0 ? "+" : ""}${lmdi.components_pp.at.toFixed(2)} pp), and Leverage (${lmdi.components_pp.em >= 0 ? "+" : ""}${lmdi.components_pp.em.toFixed(2)} pp).`
    : "Shows how changes in margins, asset efficiency, and debt add up to the total change in industry ROE.";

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
              label={data.cmie_display_mode === "derived_only" ? "Ratios view" : "Full local view"}
              tone={data.cmie_display_mode === "full" ? "accent" : "neutral"}
            />
          </div>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Click any headline card to see what the ratio means and its formula.
          </p>
        </div>
        <EvidenceDrawer overview={data} />
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <InteractiveKpiCard
          entry={METRIC_GLOSSARY.roe}
          value={h.roe != null ? `${h.roe.toFixed(2)}%` : "n/a"}
          hint={`Basis: ${h.basis} · ref ${h.cmie_roe_target?.toFixed(2) ?? "n/a"}%`}
          badge={`FY${data.headline_fy}`}
        />
        <InteractiveKpiCard
          entry={METRIC_GLOSSARY.op_margin}
          value={h.op_margin != null ? `${h.op_margin.toFixed(2)}%` : "n/a"}
          hint="Core ops (excl. treasury)"
          badge="Core"
        />
        <InteractiveKpiCard
          entry={METRIC_GLOSSARY.pm}
          value={h.pm != null ? `${h.pm.toFixed(2)}%` : "n/a"}
          hint={`Asset turn: ${h.at?.toFixed(2) ?? "n/a"}x`}
          badge="DuPont"
        />
        <InteractiveKpiCard
          entry={METRIC_GLOSSARY.de}
          value={h.de != null ? `${h.de.toFixed(2)}x` : "n/a"}
          hint={`ICR ${h.icr?.toFixed(1) ?? "n/a"}x · CR ${h.current_ratio?.toFixed(2) ?? "n/a"}x`}
          badge="Strength"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title={`LMDI 3-Factor ROE Bridge (FY${lmdi.y0} → FY${lmdi.y1})`}
          subtitle="Closing basis for like-for-like comparability; bars sum exactly to ΔROE."
          action={
            <ChartExplainDrawer
              title="LMDI 3-Factor ROE Bridge"
              takeaway={lmdiTakeaway}
              howToRead={[
                "Start on the left gray bar (FY2017 ROE) and end on the blue bar (FY2025 ROE).",
                "Teal steps pushed ROE up; red steps pulled ROE down.",
                "Adding the three middle steps equals the exact total change in ROE with zero leftover rounding gap.",
              ]}
              watchOut={[
                "Calculated on closing balance-sheet figures so changing sample counts don't distort the bridge.",
                "A lower leverage bar (negative pp) actually means the industry got safer (less debt), not weaker!",
              ]}
              formula="ΔROE = L(ROE₁, ROE₀) × [ln(AT₁/AT₀) + ln(PM₁/PM₀) + ln(EM₁/EM₀)]"
            />
          }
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
          action={
            <ChartExplainDrawer
              title="Bounded Market Concentration (HHI)"
              takeaway={
                latestHhi
                  ? `In FY${latestHhi.fy}, Indian Pharma HHI sits strictly between ${latestHhi.hhi_lower.toFixed(0)} and ${latestHhi.hhi_upper.toFixed(0)} — far below 1,500, meaning the industry is highly fragmented with no single dominant giant.`
                  : "Measures how concentrated or fragmented market share is across the sector."
              }
              howToRead={[
                "Dark blue = lower bound computed from the top tracked firms in the panel.",
                "Light blue = maximum possible HHI even if all missing smaller firms were as big as the largest leader.",
                "Dashed amber line at 1,500 marks the conventional 'moderately concentrated' threshold.",
              ]}
              watchOut={[
                "The CMIE market-share panel covers ~30.5% of the implied market and includes some parent/subsidiary overlap — which is why we show a safe range instead of one exact number.",
              ]}
              formula="HHI_lower = Σ s_j² ;  HHI_upper = HHI_lower + (100 − Σ s_j) × s_max"
            />
          }
        >
          <BoundedHhiChart points={data.bounded_hhi} />
        </Card>
      </div>

      <Card
        title="Coverage & Provisional FY2026 Lock"
        subtitle="Hatched amber bars indicate coverage < 50% — excluded from ratings and like-for-like comparisons."
        action={
          <ChartExplainDrawer
            title="Annual Corporate Coverage"
            takeaway={
              latestCov
                ? `FY${latestCov.fy} currently contains only ${latestCov.count} reporting companies (${(latestCov.coverage_ratio * 100).toFixed(1)}% of peak coverage), so it is locked as provisional and never used to grade companies.`
                : "Shows how many audited firms are included in each year's industry benchmark."
            }
            howToRead={[
              "Solid teal bars are complete audited years (≥ 50% of peak firm count).",
              "Hatched amber bars are incomplete provisional years (< 50% of peak).",
              "Hover any bar to see exact company count and percentage of the FY2021 peak (628 firms).",
            ]}
            watchOut={[
              "Never compare FY2026's average ROE or sales total directly against FY2025 — a tiny early-filer sample biases the sector average sharply.",
            ]}
          />
        }
      >
        <CoverageRibbon points={data.coverage_ribbon} />
      </Card>

      {/* Upgraded Structural Regime Breaks Timeline (no neon, refined visual hierarchy) */}
      <Card
        title="Structural Regime Breaks"
        subtitle="Major real-world events that shifted sector numbers — annotated cleanly, never artificially erased."
      >
        <div className="relative pl-4 sm:pl-0">
          <div className="hidden h-px w-full bg-[var(--border-subtle)] sm:mb-4 sm:block" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {data.regime_breaks.map((rb) => {
              const meta = BREAK_META[rb.code] ?? { category: "Event", dot: "bg-slate-500" };
              return (
                <div
                  key={rb.code}
                  className="group relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-all hover:border-[var(--border-strong)] hover:shadow-sm"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                      {meta.category}
                    </span>
                    <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-primary)]">
                      FY{rb.fy}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">{rb.label}</div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                    {rb.note}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </Card>
    </div>
  );
}
