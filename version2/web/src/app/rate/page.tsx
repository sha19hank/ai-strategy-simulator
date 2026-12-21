"use client";

import { ChevronRight, Download, FileText, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ConfidenceBarChart } from "@/components/charts/ConfidenceBarChart";
import { TrendChart } from "@/components/charts/TrendChart";
import { TwoLevelAttributionChart } from "@/components/charts/TwoLevelAttributionChart";
import { Card } from "@/components/ui/Card";
import { ChartExplainDrawer } from "@/components/ui/ChartExplainDrawer";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import { METRIC_GLOSSARY } from "@/lib/glossary";
import type {
  CompanyRatingResponse,
  SampleArchetypeMeta,
} from "@/lib/types";

const COMP_METRICS = [
  { id: "roe", label: "ROE", unit: "%" },
  { id: "op_margin", label: "Operating Margin", unit: "%" },
  { id: "pm", label: "PAT Margin", unit: "%" },
  { id: "at", label: "Asset Turnover", unit: "x" },
  { id: "sales_growth", label: "Sales Growth", unit: "%" },
  { id: "de", label: "Debt / Equity", unit: "x" },
  { id: "icr", label: "Interest Cover", unit: "x" },
  { id: "current_ratio", label: "Current Ratio", unit: "x" },
  { id: "cfo_pat", label: "CFO / PAT", unit: "x" },
  { id: "inv_days", label: "Inventory Days", unit: "d" },
  { id: "rec_days", label: "Receivable Days", unit: "d" },
  { id: "rd_sales", label: "R&D / Sales", unit: "%" },
];

const INDICATOR_UNITS: Record<string, string> = {
  roe: "%",
  roa: "%",
  pm: "%",
  op_margin: "%",
  ebit_margin: "%",
  sales_growth: "%",
  rd_sales: "%",
  de: "×",
  icr: "×",
  current_ratio: "×",
  at: "×",
  em: "×",
  cfo_pat: "×",
  inv_days: "d",
  rec_days: "d",
};

const CORE_PILLARS = ["profitability", "growth", "strength", "efficiency"] as const;

function cleanZero(val: number, digits: number): number {
  return Math.abs(val) < 0.5 * 10 ** -digits ? 0 : val;
}

function fmtWithUnit(val: number | null | undefined, digits = 2, unit = ""): string {
  if (val == null) return "—";
  return `${cleanZero(val, digits).toFixed(digits)}${unit}`;
}

function fmtGapWithUnit(val: number | null | undefined, digits = 2, unit = ""): string {
  if (val == null) return "—";
  const c = cleanZero(val, digits);
  return `${c > 0 ? "+" : ""}${c.toFixed(digits)}${unit}`;
}

function fmtToGreen(val: number | null | undefined, colour: string, unit = ""): string {
  if (colour === "Green" || colour === "n/a" || val == null) return "—";
  const c = cleanZero(val, 2);
  if (c === 0) return "—";
  return `${c < 0 ? "↓" : "↑"} ${Math.abs(c).toFixed(2)}${unit}`;
}

function signalTone(colour: string): "green" | "yellow" | "red" | "neutral" {
  if (colour === "Green") return "green";
  if (colour === "Yellow") return "yellow";
  if (colour === "Red") return "red";
  return "neutral";
}

function RatePageInner() {
  const searchParams = useSearchParams();
  const initialSession = searchParams.get("session_id");

  const [archetypes, setArchetypes] = useState<SampleArchetypeMeta[]>([]);
  const [activeArch, setActiveArch] = useState<string>("demopharma");
  const [sessionId, setSessionId] = useState<string | null>(initialSession);
  const [availableFys, setAvailableFys] = useState<number[]>([]);
  const [fy, setFy] = useState<number>(2025);
  const [y0, setY0] = useState<number | null>(null);
  const [compMetric, setCompMetric] = useState(COMP_METRICS[0]);
  const [result, setResult] = useState<CompanyRatingResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);

  const [selectedInd, setSelectedInd] = useState<string | null>(null);
  const [selectedPillar, setSelectedPillar] = useState<string | null>(null);

  const runRating = useCallback(async (sid: string, targetFy: number, baseFy: number | null) => {
    setBusy(true);
    setError(null);
    try {
      const rated = await api.rateSession(sid, targetFy, baseFy);
      setResult(rated);
      setAvailableFys(rated.available_fys);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    api.listArchetypes().then((r) => setArchetypes(r.archetypes)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!initialSession) return;
    api
      .getSessionMeta(initialSession)
      .then((meta) => {
        setSessionId(meta.session_id);
        setAvailableFys(meta.available_fys);
        const latestAudited = meta.available_fys.includes(2025)
          ? 2025
          : meta.available_fys[meta.available_fys.length - 1];
        const base = meta.available_fys.find((y) => y < latestAudited) ?? null;
        setFy(latestAudited);
        setY0(base);
        return runRating(meta.session_id, latestAudited, base);
      })
      .catch((e: Error) => setError(e.message));
  }, [initialSession, runRating]);

  async function loadArchetype(archId: string) {
    setActiveArch(archId);
    setBusy(true);
    setError(null);
    setSaveNote(null);
    setSelectedInd(null);
    setSelectedPillar(null);
    try {
      const demo = await api.createDemoSession(archId);
      setSessionId(demo.session_id);
      setAvailableFys(demo.available_fys);
      const target = demo.available_fys.includes(2025)
        ? 2025
        : demo.available_fys[demo.available_fys.length - 1];
      const base = demo.available_fys.includes(2021)
        ? 2021
        : demo.available_fys.find((y) => y < target) ?? null;
      setFy(target);
      setY0(base);
      await runRating(demo.session_id, target, base);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveToWorkspace() {
    if (!sessionId || !result) return;
    const token = typeof window !== "undefined" ? window.localStorage.getItem("v2_dev_jwt") : null;
    if (!token) {
      setSaveNote("Sign in via the top-right Profile icon first to save encrypted workspaces.");
      return;
    }
    setBusy(true);
    setSaveNote(null);
    try {
      const saved = await api.saveWorkspace(token, sessionId, result.company_name);
      setSaveNote(`Saved encrypted workspace: ${saved.label}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function wipeSession() {
    if (!sessionId) return;
    try {
      await api.deleteSession(sessionId);
    } catch {
      // ignore if already expired
    }
    setSessionId(null);
    setResult(null);
    setAvailableFys([]);
    setSelectedInd(null);
    setSelectedPillar(null);
  }

  const activeIndRow = selectedInd && result ? result.rating.indicators[selectedInd] : null;
  const activeTau = selectedInd && result?.tau_breakdown ? result.tau_breakdown[selectedInd] : null;
  const activeGlossary = selectedInd ? METRIC_GLOSSARY[selectedInd] : null;
  const activePillarInfo = selectedPillar && result ? result.rating.pillars[selectedPillar] : null;
  const activePillarMembers =
    selectedPillar && result?.pillar_members ? result.pillar_members[selectedPillar] ?? [] : [];

  const compPoints = (result?.comparison_series ?? []).map((row) => ({
    fy: Number(row.fy),
    value: row[`company_${compMetric.id}`] == null ? null : Number(row[`company_${compMetric.id}`]),
    status: String(row.status ?? "audited"),
  }));
  const indPoints = (result?.comparison_series ?? []).map((row) => ({
    fy: Number(row.fy),
    value: row[`industry_${compMetric.id}`] == null ? null : Number(row[`industry_${compMetric.id}`]),
    status: String(row.status ?? "audited"),
  }));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Company Rating</h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Compare any company against the Indian Pharma sector. Click any pillar card or indicator row for live math.
          </p>
        </div>
        <Link
          href="/data-lab"
          className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium hover:border-[var(--border-strong)]"
        >
          Upload my own file →
        </Link>
      </header>

      {/* 5 Instant Synthetic Sample Archetypes */}
      <Card
        title="Try a Sample Company (Instant — No Upload)"
        subtitle="Click any archetype below to see how tolerance bands, leverage caps, debt-free handling, and partial ratings behave."
      >
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {archetypes.map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={busy}
              onClick={() => void loadArchetype(a.id)}
              className={`rounded-xl border p-3 text-left transition-all disabled:opacity-50 ${
                activeArch === a.id && result?.company_name === a.company_name
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div className="text-xs font-semibold text-[var(--ink-primary)]">{a.label}</div>
              <p className="mt-1 text-[10px] leading-snug text-[var(--ink-secondary)]">{a.tagline}</p>
            </button>
          ))}
        </div>
      </Card>

      {error && (
        <div className="rounded-xl border border-red-200 bg-[var(--signal-red-bg)] px-4 py-3 text-xs text-[var(--signal-red)]">
          {error}
        </div>
      )}
      {saveNote && (
        <div className="rounded-xl border border-teal-200 bg-[var(--signal-green-bg)] px-4 py-3 text-xs text-[var(--signal-green)]">
          {saveNote}
        </div>
      )}

      {busy && !result && <LoadingSkeleton />}

      {result && sessionId && (
        <>
          {/* Summary Header + Clear Rated Year / Base Year Labels */}
          <div className="card-surface flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{result.company_name}</h2>
                <SignalBadge label={`Overall: ${result.rating.overall}`} tone={signalTone(result.rating.overall)} />
                <SignalBadge
                  label={`Confidence: ${result.rating.confidence_label} (${result.rating.confidence.toFixed(2)})`}
                  tone={
                    result.rating.confidence_label === "High"
                      ? "green"
                      : result.rating.confidence_label === "Medium"
                        ? "yellow"
                        : "red"
                  }
                />
                {result.rating.partial.length > 0 && <SignalBadge label="Partial" tone="yellow" />}
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                FY{result.rating.fy} · {result.accounting_basis} · {result.statement_status} ·{" "}
                Ratios: <strong>{result.rating.basis}</strong> balance · σ &amp; ΔROE:{" "}
                <strong>{result.rating.dispersion_basis}</strong> balance
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Confidence reflects data &amp; benchmark reliability (not business quality)
                {result.statement_status === "unaudited" ? " · unaudited inputs" : ""}
                {result.rating.partial.length > 0 ? " · partial fields" : ""}.
              </p>
              {availableFys.length === 1 && (
                <p className="mt-1 inline-block rounded-lg border border-blue-200/70 bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] text-[var(--ink-primary)]">
                  <strong>Single-year startup mode:</strong> ratios use <strong>closing balances</strong>.
                  {result.rating.overall === "Insufficient evidence"
                    ? " Individual ratios are shown below; add debt/liquidity fields (Strength pillar) to unlock an Overall signal with 1 year of data."
                    : " Growth (YoY) unlocks once a 2nd fiscal year is added."}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[10px] font-medium text-[var(--ink-muted)]">
                <span className="mb-0.5 block" title="The fiscal year whose ratios are graded against the industry.">
                  Rated Year
                </span>
                <select
                  value={fy}
                  onChange={(e) => {
                    const nextFy = Number(e.target.value);
                    setFy(nextFy);
                    void runRating(sessionId, nextFy, y0 && y0 < nextFy ? y0 : null);
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)]"
                >
                  {availableFys.map((y) => (
                    <option key={y} value={y}>FY{y}</option>
                  ))}
                </select>
              </label>

              <label className="text-[10px] font-medium text-[var(--ink-muted)]">
                <span className="mb-0.5 block" title="Starting year for calculating Two-Level ROE change (Base FY → Rated FY).">
                  Compare From (Base)
                </span>
                <select
                  value={y0 ?? ""}
                  onChange={(e) => {
                    const nextY0 = e.target.value ? Number(e.target.value) : null;
                    setY0(nextY0);
                    void runRating(sessionId, fy, nextY0);
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)]"
                >
                  <option value="">None</option>
                  {availableFys.filter((y) => y < fy).map((y) => (
                    <option key={y} value={y}>FY{y}</option>
                  ))}
                </select>
              </label>

              <a
                href={api.reportCsvUrl(sessionId, fy)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </a>
              <a
                href={api.reportHtmlUrl(sessionId, fy, y0)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
              >
                <FileText className="h-3.5 w-3.5" /> PDF
              </a>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveToWorkspace()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
              >
                <Save className="h-3.5 w-3.5" /> Save
              </button>
              <button
                type="button"
                onClick={() => void wipeSession()}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-[var(--signal-red)] hover:bg-[var(--signal-red-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Wipe
              </button>
            </div>
          </div>

          {/* Clickable 4 Pillar Cards (always shows missing core pillars explicitly) */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              ...CORE_PILLARS,
              ...Object.keys(result.rating.pillars).filter(
                (p) => !(CORE_PILLARS as readonly string[]).includes(p)
              ),
            ].map((name) => {
              const info = result.rating.pillars[name];
              if (!info) {
                return (
                  <div
                    key={name}
                    className="card-surface border-dashed p-4 text-left opacity-80"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold capitalize text-[var(--ink-secondary)]">
                        {name}
                      </span>
                      <SignalBadge label="Not assessed" tone="neutral" />
                    </div>
                    <div className="mt-2 font-mono text-2xl font-semibold text-[var(--ink-muted)]">
                      —
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--ink-muted)]">
                      Missing required fields
                    </div>
                  </div>
                );
              }
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelectedPillar(name)}
                  className="card-surface p-4 text-left transition-all hover:border-[var(--accent)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold capitalize text-[var(--ink-secondary)]">
                      {name}
                    </span>
                    <SignalBadge label={info.colour} tone={signalTone(info.colour)} />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold">
                    {cleanZero(info.score, 2) > 0 ? "+" : ""}
                    {cleanZero(info.score, 2).toFixed(2)}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                    <span>{info.n} indicator(s){info.forced ? ` · ${info.forced}` : info.gated ? " · gated" : ""}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--accent)]" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Explicit Overall Decision Trace — shows EXACTLY how Green/Yellow/Red was decided */}
          {result.overall_trace && (
            <Card
              title={`Why Overall = ${result.overall_trace.overall}?`}
              subtitle={result.overall_trace.summary}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="py-2 pr-3">Rule (checked in order)</th>
                      <th className="py-2 pr-3">This Company</th>
                      <th className="py-2">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {result.overall_trace.rules.map((rr) => (
                      <tr
                        key={rr.id}
                        className={rr.matched ? "bg-[var(--accent-soft)]/70 font-medium" : "text-[var(--ink-muted)]"}
                      >
                        <td className="py-2 pr-3">{rr.label}</td>
                        <td className="py-2 pr-3 font-mono text-[11px]">{rr.actual}</td>
                        <td className="py-2">
                          {rr.matched ? (
                            <SignalBadge label="Matched" tone="accent" />
                          ) : (
                            <span>—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {result.overall_trace.overrides.length > 0 && (
                <div className="mt-4 space-y-1.5 rounded-xl border border-amber-200/80 bg-[var(--signal-yellow-bg)] p-3.5 text-xs">
                  <div className="font-semibold text-[var(--signal-yellow)]">
                    Safety Gate Overrides Applied
                  </div>
                  <ul className="space-y-1 text-[var(--ink-primary)]">
                    {result.overall_trace.overrides.map((o, idx) => (
                      <li key={`${o.scope}-${idx}`}>
                        <strong>{o.scope}</strong> — {o.effect}:{" "}
                        <span className="text-[var(--ink-secondary)]">{o.reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}

          {/* NEW: Research-style Company vs Industry Comparison Trend Chart */}
          {compPoints.length >= 2 && (
            <Card
              title={`${compMetric.label}: Company vs Industry`}
              subtitle="Solid blue = Company · Dashed slate = Industry aggregate. Scroll or drag slider to zoom; hover for exact gap."
              action={
                <ChartExplainDrawer
                  title="Company vs Industry Trend"
                  takeaway={`Plots ${result.company_name} directly against the audited Indian Pharma aggregate using the exact same formula for both lines.`}
                  howToRead={[
                    "Solid blue line is the company you are rating; dashed gray line is the industry benchmark.",
                    "Hover any year to see both values, the exact difference (Gap), and any macro event note.",
                    "Amber dots mark provisional low-coverage benchmark years (FY2026).",
                  ]}
                  watchOut={[
                    "If the company is much smaller or in a niche segment (like Biologics), check Reference-Class Fit in the Confidence chart below.",
                  ]}
                  formula={METRIC_GLOSSARY[compMetric.id]?.formula}
                />
              }
            >
              <div className="mb-3 flex flex-wrap gap-1.5">
                {COMP_METRICS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCompMetric(opt)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      compMetric.id === opt.id
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <TrendChart
                label={result.company_name}
                comparisonLabel="Indian Pharma Industry"
                unit={compMetric.unit}
                points={compPoints}
                comparisonPoints={indPoints}
                regimeBreaks={result.regime_breaks ?? []}
                height={330}
              />
            </Card>
          )}

          {/* Clickable Indicator Breakdown Table */}
          <Card
            title="Indicator Breakdown & Signal Stability"
            subtitle="Click any row to inspect its exact formula and live τ calculation. Signal Stability (% G/Y/R) is NOT the ratio value — it is the share of 4,000 stress-test draws staying in each colour."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <tr>
                    <th className="py-2 pr-3">Indicator (click)</th>
                    <th className="py-2 pr-3">Value</th>
                    <th className="py-2 pr-3">Bench (B)</th>
                    <th className="py-2 pr-3">Gap</th>
                    <th className="py-2 pr-3" style={{ textTransform: "none" }}>τ</th>
                    <th className="py-2 pr-3">Signal</th>
                    <th className="w-40 py-2 pr-3">Signal Stability</th>
                    <th className="py-2">Δ to Green</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                  {Object.entries(result.rating.indicators).map(([id, row]) => {
                    const unit = INDICATOR_UNITS[id] ?? "";
                    const pG = (row.probs?.Green ?? 0) * 100;
                    const pY = (row.probs?.Yellow ?? 0) * 100;
                    const pR = (row.probs?.Red ?? 0) * 100;
                    return (
                      <tr
                        key={id}
                        onClick={() => setSelectedInd(id)}
                        className="cursor-pointer transition-colors hover:bg-[var(--accent-soft)]/50"
                      >
                        <td className="py-2.5 pr-3 font-sans font-semibold text-[var(--ink-primary)]">
                          <span className="underline decoration-[var(--border-strong)] decoration-dotted underline-offset-4">
                            {id}
                          </span>
                          {row.tag && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                              {row.tag}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          {row.display ?? (row.value != null ? fmtWithUnit(row.value, 2, unit) : "n/a")}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--ink-secondary)]">
                          {fmtWithUnit(row.benchmark, 2, unit)}
                        </td>
                        <td className="py-2.5 pr-3">
                          {fmtGapWithUnit(row.gap, 2, unit)}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--accent)] font-semibold">
                          {fmtWithUnit(row.tau, 3, unit)}
                        </td>
                        <td className="py-2.5 pr-3 font-sans">
                          <SignalBadge label={row.colour} tone={signalTone(row.colour)} />
                        </td>
                        <td className="py-2.5 pr-3">
                          {Object.keys(row.probs || {}).length === 0 ? (
                            <span className="text-[var(--ink-muted)]">—</span>
                          ) : row.tag === "leverage-driven" && row.colour !== "Green" ? (
                            <div className="space-y-0.5">
                              <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-800">
                                Capped → Yellow
                              </span>
                              <div className="text-[10px] text-[var(--ink-muted)]">
                                pre-gate: {pG.toFixed(0)}% G
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                                <div style={{ width: `${pG}%` }} className="bg-[var(--signal-green)]" />
                                <div style={{ width: `${pY}%` }} className="bg-amber-500" />
                                <div style={{ width: `${pR}%` }} className="bg-[var(--signal-red)]" />
                              </div>
                              <div className="text-[10px] text-[var(--ink-muted)]">
                                {pG.toFixed(0)}% G · {pY.toFixed(0)}% Y · {pR.toFixed(0)}% R
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 whitespace-nowrap text-[var(--ink-secondary)]">
                          {fmtToGreen(row.x_to_green, row.colour, unit)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="Six-Component Confidence Score"
              subtitle="Geometric mean; any component < 0.30 withholds the overall signal."
              action={
                <ChartExplainDrawer
                  title="Six-Component Confidence Score"
                  takeaway={`Overall confidence is ${result.rating.confidence_label} (${result.rating.confidence.toFixed(3)}). It multiplies all 6 checks together so one weak link can't hide behind 5 strong ones.`}
                  howToRead={[
                    "Teal bars (≥ 0.60) are solid; amber (0.30–0.60) means moderate caution; red (< 0.30) triggers withholding.",
                    "Dashed red line at 0.30 is the hard floor.",
                  ]}
                  watchOut={[
                    "Dispersion Source is 0.60 today because we compare against industry time-series history instead of a large same-year peer pool.",
                  ]}
                  formula="C = (c₁ × c₂ × c₃ × c₄ × c₅ × c₆)^(1/6)"
                />
              }
            >
              <ConfidenceBarChart components={result.rating.confidence_components} />
            </Card>

            <Card
              title={
                result.two_level_attribution
                  ? `Two-Level ΔROE Attribution (FY${result.two_level_attribution.y0} → FY${result.two_level_attribution.y1})`
                  : "Two-Level ΔROE Attribution"
              }
              subtitle="Closing basis: separates industry-wide tailwinds from company-specific execution."
              action={
                <ChartExplainDrawer
                  title="Two-Level ROE Attribution"
                  takeaway={
                    result.two_level_attribution
                      ? `Splits the company's total ROE change between FY${result.two_level_attribution.y0} and FY${result.two_level_attribution.y1} into what the entire pharma sector did vs what this specific company did differently.`
                      : "Pick an earlier Base FY with positive ROE to compute attribution."
                  }
                  howToRead={[
                    "Gray bar = 'Industry moved' (sector-wide tailwind or headwind).",
                    "Blue bar = 'Company moved' (company-specific outperformance or lag).",
                    "Across Asset Turnover, PAT Margin, and Leverage, the parts sum exactly to Total ΔROE.",
                  ]}
                  watchOut={[
                    "Calculated on closing basis so shifts in sector firm count never distort the split.",
                  ]}
                  formula="industry_f = L × ln(f_i,1 / f_i,0) ;  specific_f = L × [ln(f_c,1/f_c,0) − ln(f_i,1/f_i,0)]"
                />
              }
            >
              {result.two_level_attribution ? (
                <TwoLevelAttributionChart rows={result.two_level_attribution.rows} />
              ) : (
                <p className="py-8 text-xs text-[var(--ink-muted)]">
                  Select an earlier Base FY with positive ROE and DuPont factors to compute attribution.
                </p>
              )}
            </Card>
          </div>

          <Card title="Rule-Based Insights (Templates Only)" subtitle="Deterministic callouts — zero LLM text generation.">
            <ul className="space-y-2.5 text-xs">
              {result.insights.map((ins, i) => (
                <li key={`${ins.code}-${i}`} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                  <div className="flex items-center gap-2">
                    <SignalBadge
                      label={ins.severity}
                      tone={ins.severity === "critical" ? "red" : ins.severity === "attention" ? "yellow" : "neutral"}
                    />
                    <span className="font-semibold text-[var(--ink-primary)]">{ins.title}</span>
                  </div>
                  <p className="mt-1.5 text-[var(--ink-secondary)]">{ins.body}</p>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      {/* Click-to-Explain Indicator Drawer (shows LIVE tau math!) */}
      {selectedInd && activeIndRow && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/20 backdrop-blur-[1px]"
          onClick={() => setSelectedInd(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold">{activeGlossary?.label ?? selectedInd}</h3>
                  <SignalBadge label={activeIndRow.colour} tone={signalTone(activeIndRow.colour)} />
                </div>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">Indicator explanation &amp; live τ math</p>
              </div>
              <button type="button" onClick={() => setSelectedInd(null)} className="rounded-lg p-1 hover:bg-[var(--bg-subtle)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 flex-1 space-y-4 overflow-y-auto text-xs leading-relaxed">
              {activeGlossary && (
                <>
                  <p className="text-[var(--ink-secondary)]">{activeGlossary.short}</p>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                    <div className="text-[10px] font-semibold uppercase text-[var(--ink-muted)]">Formula</div>
                    <code className="mt-1 block font-mono text-[11px]">{activeGlossary.formula}</code>
                  </div>
                </>
              )}
              {activeTau && (
                <div className="rounded-xl border border-blue-200/80 bg-[var(--accent-soft)] p-4">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    How τ was calculated for this row
                  </div>
                  <div className="mt-2 space-y-1 font-mono text-[11px]">
                    <div>κ × σ = {activeTau.kappa} × {activeTau.sigma.toFixed(3)}{INDICATOR_UNITS[selectedInd] ?? ""} = <strong>{activeTau.kappa_sigma.toFixed(3)}{INDICATOR_UNITS[selectedInd] ?? ""}</strong></div>
                    <div>abs floor = <strong>{activeTau.floor.toFixed(3)}{INDICATOR_UNITS[selectedInd] ?? ""}</strong></div>
                    <div>10% × |B| = <strong>{activeTau.rel_10.toFixed(3)}{INDICATOR_UNITS[selectedInd] ?? ""}</strong></div>
                    <div className="border-t border-blue-200 pt-1.5 font-semibold">
                      τ = max(…) = {activeTau.tau.toFixed(3)}{INDICATOR_UNITS[selectedInd] ?? ""} <span className="font-sans font-normal text-[var(--ink-secondary)]">(driven by {activeTau.driver})</span>
                    </div>
                  </div>
                </div>
              )}
              {activeIndRow.colour !== "Green" && activeIndRow.colour !== "n/a" && activeIndRow.x_to_green != null && cleanZero(activeIndRow.x_to_green, 2) !== 0 && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <strong>Distance to Green:</strong>{" "}
                  {activeIndRow.x_to_green < 0 ? "must decrease by " : "must increase by "}
                  <code>{Math.abs(activeIndRow.x_to_green).toFixed(2)}{INDICATOR_UNITS[selectedInd] ?? ""}</code>{" "}
                  to reach the Green threshold (arithmetic only, not advice).
                </div>
              )}
              {activeGlossary?.trap && (
                <div className="rounded-lg border border-amber-200/80 bg-[var(--signal-yellow-bg)] p-3">
                  <strong>Watch out:</strong> {activeGlossary.trap}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Click-to-Explain Pillar Drawer */}
      {selectedPillar && activePillarInfo && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/20 backdrop-blur-[1px]"
          onClick={() => setSelectedPillar(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold capitalize">{selectedPillar} Pillar</h3>
                <SignalBadge label={activePillarInfo.colour} tone={signalTone(activePillarInfo.colour)} />
              </div>
              <button type="button" onClick={() => setSelectedPillar(null)} className="rounded-lg p-1 hover:bg-[var(--bg-subtle)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 space-y-4 text-xs">
              <p className="text-[var(--ink-secondary)]">
                Each scored indicator inside a pillar contributes <strong>+1 (Green)</strong>,{" "}
                <strong>0 (Yellow)</strong>, or <strong>−1 (Red)</strong>. We take the simple average:
                above <strong>+0.50</strong> is Green, below <strong>−0.50</strong> is Red, otherwise Yellow.
              </p>
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-[var(--border-subtle)] font-sans text-[10px] uppercase text-[var(--ink-muted)]">
                  <tr>
                    <th className="py-2">Indicator</th>
                    <th className="py-2">Colour</th>
                    <th className="py-2 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {activePillarMembers.map((m) => (
                    <tr key={m.indicator}>
                      <td className="py-2 font-semibold">{m.indicator}</td>
                      <td className="py-2 font-sans">
                        <SignalBadge label={m.colour} tone={signalTone(m.colour)} />
                      </td>
                      <td className="py-2 text-right">{m.score > 0 ? `+${m.score}` : m.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="rounded-lg bg-[var(--accent-soft)] p-3 font-mono text-xs">
                Mean score = <strong>{activePillarInfo.score.toFixed(2)}</strong>
                {activePillarInfo.forced ? ` (overridden by ${activePillarInfo.forced})` : ""}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RatePage() {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <RatePageInner />
    </Suspense>
  );
}
