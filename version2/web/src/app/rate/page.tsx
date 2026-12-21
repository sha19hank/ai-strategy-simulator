"use client";

import {
  ArrowRight,
  Building2,
  ChevronRight,
  Download,
  FileText,
  FlaskConical,
  Rocket,
  Save,
  Scale,
  Trash2,
  TrendingDown,
  X,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ConfidenceBarChart } from "@/components/charts/ConfidenceBarChart";
import { TrendChart } from "@/components/charts/TrendChart";
import { TwoLevelAttributionChart } from "@/components/charts/TwoLevelAttributionChart";
import { Card } from "@/components/ui/Card";
import { ChartExplainDrawer } from "@/components/ui/ChartExplainDrawer";
import { ColumnTooltip } from "@/components/ui/ColumnTooltip";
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

function heroCardTint(colour: string): string {
  if (colour === "Green") {
    return "border-teal-300/80 bg-gradient-to-br from-[#ecf9f7] via-[#f5fcfa] to-white shadow-[0_1px_3px_rgba(15,118,110,0.08)]";
  }
  if (colour === "Yellow") {
    return "border-amber-300/80 bg-gradient-to-br from-[#fef7ec] via-[#fffcf5] to-white shadow-[0_1px_3px_rgba(180,83,9,0.08)]";
  }
  if (colour === "Red") {
    return "border-red-300/80 bg-gradient-to-br from-[#fef2f2] via-[#fff7f7] to-white shadow-[0_1px_3px_rgba(185,28,28,0.08)]";
  }
  return "border-[var(--border-subtle)] bg-[var(--bg-surface)]";
}

function pillarCardTint(colour: string): string {
  if (colour === "Green") {
    return "border-teal-200/90 bg-gradient-to-b from-[#ecf9f7] to-white hover:border-[var(--signal-green)]";
  }
  if (colour === "Yellow") {
    return "border-amber-200/90 bg-gradient-to-b from-[#fef7ec] to-white hover:border-amber-500";
  }
  if (colour === "Red") {
    return "border-red-200/90 bg-gradient-to-b from-[#fef2f2] to-white hover:border-[var(--signal-red)]";
  }
  return "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]";
}

const ARCHETYPE_ICONS: Record<string, typeof Building2> = {
  demopharma: Building2,
  debt_free_biotech: FlaskConical,
  high_leverage: Scale,
  loss_burn_api: TrendingDown,
  tier0_startup: Rocket,
};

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
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95"
        >
          Upload my own file →
        </Link>
      </header>

      {/* 5 Instant Synthetic Sample Archetypes — clean neutral single row with highlighted borders */}
      <Card
        title="Try a Sample Company (Instant — No Upload)"
        subtitle="Click any archetype below to see how tolerance bands, leverage caps, debt-free handling, and partial ratings behave."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {archetypes.map((a) => {
            const Icon = ARCHETYPE_ICONS[a.id] ?? Building2;
            const isActive = activeArch === a.id && result?.company_name === a.company_name;
            return (
              <button
                key={a.id}
                type="button"
                disabled={busy}
                onClick={() => void loadArchetype(a.id)}
                className={`group flex h-full flex-col justify-between rounded-xl border-[1.5px] p-3.5 text-left transition-all disabled:opacity-50 ${
                  isActive
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] shadow-sm ring-2 ring-[var(--accent)]/15"
                    : "border-[var(--border-strong)] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-[var(--accent)] hover:shadow-md"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                        isActive
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] group-hover:bg-[var(--accent-soft)] group-hover:text-[var(--accent)]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <ArrowRight
                      className={`h-3.5 w-3.5 transition-all ${
                        isActive
                          ? "text-[var(--accent)]"
                          : "text-[var(--border-strong)] group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
                      }`}
                    />
                  </div>
                  <div className="mt-2.5 text-xs font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)]">
                    {a.label}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--ink-secondary)]">
                    {a.tagline}
                  </p>
                </div>
              </button>
            );
          })}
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

      {result && sessionId && (() => {
        // Compute dynamic focus pointers directly from this company's actual rating data
        const scoredRows = Object.entries(result.rating.indicators).filter(
          ([, row]) => row.colour !== "n/a"
        );
        const redItems = scoredRows
          .filter(([, row]) => row.colour === "Red")
          .sort((a, b) => {
            const ta = result.tau_breakdown?.[a[0]]?.tau ?? 1;
            const tb = result.tau_breakdown?.[b[0]]?.tau ?? 1;
            const da = a[1].x_to_green != null ? Math.abs(a[1].x_to_green) / Math.max(ta, 1e-6) : 99;
            const db = b[1].x_to_green != null ? Math.abs(b[1].x_to_green) / Math.max(tb, 1e-6) : 99;
            return db - da;
          });
        const closestWins = scoredRows
          .filter(([, row]) => row.colour === "Yellow" && row.x_to_green != null && cleanZero(row.x_to_green, 2) !== 0 && row.tag !== "leverage-driven")
          .sort((a, b) => {
            const ta = result.tau_breakdown?.[a[0]]?.tau ?? 1;
            const tb = result.tau_breakdown?.[b[0]]?.tau ?? 1;
            const da = Math.abs(a[1].x_to_green ?? 0) / Math.max(ta, 1e-6);
            const db = Math.abs(b[1].x_to_green ?? 0) / Math.max(tb, 1e-6);
            return da - db;
          })
          .slice(0, 3);
        const leverageCapped = scoredRows.filter(([, row]) => row.tag === "leverage-driven");
        const greenPillars = Object.entries(result.rating.pillars).filter(([, p]) => p.colour === "Green").map(([k]) => k);
        const weakPillars = Object.entries(result.rating.pillars).filter(([, p]) => p.colour !== "Green").map(([k]) => k);
        const totalDeltaRoe = result.two_level_attribution?.rows.find((r) => r.factor === "sum")?.total_pp;

        let upgradeGoal = "";
        if (result.rating.overall === "Insufficient evidence") {
          upgradeGoal = "Resolve missing core data/coverage checks (e.g., add Strength balance-sheet fields or pick an audited FY) to unlock an Overall rating.";
        } else if (result.rating.partial.length > 0) {
          upgradeGoal = "Financial Strength is missing, which caps Overall at Yellow. Add debt, interest, or current-asset/liability columns to unlock Green eligibility.";
        } else if (result.rating.overall === "Red") {
          upgradeGoal = "Lift Financial Strength out of Red first and reduce Red pillars below 2 to exit the Red tier.";
        } else if (result.rating.overall === "Yellow") {
          const need = Math.max(1, 3 - greenPillars.length);
          const targets = weakPillars.slice(0, 2).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" or ");
          upgradeGoal = `Lift ${need} more pillar${need > 1 ? "s" : ""} (e.g. ${targets || "remaining Yellow pillars"}) to Green while keeping Profitability & Strength out of Red.`;
        } else {
          upgradeGoal = "Overall is Green — keep Profitability and Financial Strength above their tolerance floors (−τ) to defend this tier.";
        }

        return (
        <>
          {/* Summary Header — dynamically tinted by overall rating colour */}
          <div
            className={`flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-card)] border-[1.5px] p-5 transition-colors duration-300 ${heroCardTint(
              result.rating.overall
            )}`}
          >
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
                <span
                  className="mb-0.5 block cursor-help underline decoration-dotted underline-offset-2"
                  title="Starting year from YOUR uploaded company data for the Two-Level ΔROE Attribution chart (Start FY → Rated FY). Does NOT change the industry benchmark year — Rated Year is always compared against the same industry FY."
                >
                  ΔROE Start Year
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
                  className={`rounded-[var(--radius-card)] border-[1.5px] p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-200 ${pillarCardTint(
                    info.colour
                  )}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold capitalize text-[var(--ink-primary)]">
                      {name}
                    </span>
                    <SignalBadge label={info.colour} tone={signalTone(info.colour)} />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-[var(--ink-primary)]">
                    {cleanZero(info.score, 2) > 0 ? "+" : ""}
                    {cleanZero(info.score, 2).toFixed(2)}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
                    <span>{info.n} indicator(s){info.forced ? ` · ${info.forced}` : info.gated ? " · gated" : ""}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Minimal Monochrome Overall Decision Trace — no extra colours */}
          {result.overall_trace && (
            <Card
              title={`Why Overall = ${result.overall_trace.overall}?`}
              subtitle={result.overall_trace.summary}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="py-1.5 pr-3 font-medium">Rule (checked in order)</th>
                      <th className="py-1.5 pr-3 font-medium">This Company</th>
                      <th className="py-1.5 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {result.overall_trace.rules.map((rr) => (
                      <tr
                        key={rr.id}
                        className={
                          rr.matched
                            ? "font-semibold text-[var(--ink-primary)]"
                            : "text-[var(--ink-muted)]"
                        }
                      >
                        <td className="py-2 pr-3">{rr.label}</td>
                        <td className="py-2 pr-3 font-mono text-[11px]">{rr.actual}</td>
                        <td className="py-2 text-right font-mono text-[11px]">
                          {rr.matched ? "✓ Matched" : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {result.overall_trace.overrides.length > 0 && (
                <div className="mt-3 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--ink-secondary)]">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    Safety gate overrides &amp; active caps:{" "}
                  </span>
                  {result.overall_trace.overrides
                    .map((o) => `${o.scope} — ${o.effect}`)
                    .join(" · ")}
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

          {/* Clickable Indicator Breakdown Table with hoverable header explanations */}
          <Card
            title="Indicator Breakdown & Signal Stability"
            subtitle="Hover any column header to explain it, or click any row to inspect its exact formula and live τ calculation."
          >
            <div className="overflow-x-auto pb-2">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <tr>
                    <th className="py-2 pr-3">
                      <ColumnTooltip
                        label="Indicator"
                        title="Financial Metric ID"
                        body="Canonical ratio being compared to the Indian Pharma sector. Click any row below to open its full formula and live τ breakdown."
                        extra="11 scored + context / guardrails"
                      />
                    </th>
                    <th className="py-2 pr-3">
                      <ColumnTooltip
                        label="Value"
                        title={`Company Value (FY${result.rating.fy})`}
                        body="Your company's calculated ratio using the exact same formula as the industry aggregate. Special cases show flags like 'debt_free (n/m)' or 'loss_and_cash_burn'."
                      />
                    </th>
                    <th className="py-2 pr-3">
                      <ColumnTooltip
                        label="Bench (B)"
                        title="Industry Benchmark Center (B)"
                        body={`The audited FY${result.rating.fy} Indian Pharma sector value this ratio is measured against.`}
                      />
                    </th>
                    <th className="py-2 pr-3">
                      <ColumnTooltip
                        label="Gap"
                        title="Directional Gap"
                        body="Difference between your company and the benchmark, adjusted so positive (+) ALWAYS means better (even for lower-is-better ratios like D/E and inventory days)."
                        extra="gap = dir × (value − B)"
                      />
                    </th>
                    <th className="py-2 pr-3">
                      <ColumnTooltip
                        label={<span className="normal-case">τ</span>}
                        title="Tolerance Band (τ)"
                        body="Noise buffer around the benchmark. Differences smaller than ±τ stay Yellow so minor yearly fluctuations never trigger false Green/Red flips."
                        extra="τ = max(κ×σ, floor, 10%×|B|)"
                        align="right"
                      />
                    </th>
                    <th className="py-2 pr-3">
                      <ColumnTooltip
                        label="Signal"
                        title="Assigned Rating Signal"
                        body="Final G/Y/R signal after applying tolerance τ AND any safety gates (such as the Leverage Gate on ROE or double-negative cash burn)."
                        extra=">+τ Green · ±τ Yellow · <−τ Red"
                        align="right"
                      />
                    </th>
                    <th className="w-40 py-2 pr-3">
                      <ColumnTooltip
                        label="Signal Stability"
                        title="Monte-Carlo Signal Stability"
                        body="NOT the financial ratio itself. Shows the % of 4,000 stress-test draws (wiggling τ and coverage uncertainty) that stay Green, Yellow, or Red. Leverage-capped rows show 'pre-gate'."
                        extra="4,000 tolerance/coverage draws"
                        align="right"
                      />
                    </th>
                    <th className="py-2">
                      <ColumnTooltip
                        label="Δ to Green"
                        title="Arithmetic Distance to Green"
                        body="How far the ratio must move to cross the Green threshold (+τ above benchmark). ↑ means increase; ↓ means decrease (e.g. lower Debt/Equity). Arithmetic only, not advice."
                        align="right"
                      />
                    </th>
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
                <div className="flex items-center gap-2">
                  <SignalBadge
                    label={`${result.rating.confidence_label} (${result.rating.confidence.toFixed(2)})`}
                    tone={
                      result.rating.confidence_label === "High"
                        ? "green"
                        : result.rating.confidence_label === "Medium"
                          ? "yellow"
                          : "red"
                    }
                  />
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
                </div>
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
                <div className="flex items-center gap-2">
                  {totalDeltaRoe != null && (
                    <SignalBadge
                      label={`Total Δ: ${cleanZero(totalDeltaRoe, 2) > 0 ? "+" : ""}${cleanZero(totalDeltaRoe, 2).toFixed(2)} pp`}
                      tone={cleanZero(totalDeltaRoe, 2) >= 0 ? "green" : "red"}
                    />
                  )}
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
                </div>
              }
            >
              {result.two_level_attribution ? (
                <TwoLevelAttributionChart rows={result.two_level_attribution.rows} />
              ) : (
                <p className="py-12 text-xs text-[var(--ink-muted)]">
                  Select an earlier Base FY with positive ROE and DuPont factors to compute attribution.
                </p>
              )}
            </Card>
          </div>

          <Card
            title="Rule-Based Insights & Focus Areas"
            subtitle="Dynamically generated from this company's actual rating report — zero LLM guesses. Click any metric chip to view its live τ math."
          >
            <div className="space-y-4 text-xs">
              {/* Dynamic Upgrade Path banner */}
              <div className="rounded-xl border border-blue-200/80 bg-[var(--accent-soft)] p-4">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Path to Improve Overall Rating ({result.rating.overall})
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-primary)]">
                  {upgradeGoal}
                </p>
              </div>

              {/* Priority Focus Areas (Red risks vs Yellow closest wins) */}
              {(redItems.length > 0 || closestWins.length > 0 || leverageCapped.length > 0) && (
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                    <div className="text-[11px] font-semibold text-[var(--ink-primary)]">
                      {redItems.length > 0 ? "Priority Drags (Red Indicators)" : "Leverage / Gate Watch"}
                    </div>
                    {redItems.length > 0 ? (
                      <ul className="mt-2.5 space-y-2">
                        {redItems.slice(0, 4).map(([id, row]) => {
                          const unit = INDICATOR_UNITS[id] ?? "";
                          return (
                            <li key={id} className="flex items-center justify-between gap-2 rounded-lg border border-red-200/70 bg-white px-3 py-2">
                              <button
                                type="button"
                                onClick={() => setSelectedInd(id)}
                                className="font-mono text-[11px] font-semibold text-[var(--signal-red)] hover:underline"
                              >
                                {id}
                              </button>
                              <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                                {row.display ?? fmtWithUnit(row.value, 2, unit)}
                                {row.x_to_green != null && cleanZero(row.x_to_green, 2) !== 0
                                  ? ` · ${fmtToGreen(row.x_to_green, row.colour, unit)} to Green`
                                  : ""}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : leverageCapped.length > 0 ? (
                      <p className="mt-2 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                        {leverageCapped.map(([id]) => id).join(", ")} cleared the Green statistical band but was capped by the leverage safety gate. Improve core ROA or trim leverage below 1.5× industry.
                      </p>
                    ) : (
                      <p className="mt-2 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                        Zero Red indicators — no urgent breakdown areas detected in FY{result.rating.fy}. Focus on lifting the closest Yellow indicators on the right.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                    <div className="text-[11px] font-semibold text-[var(--ink-primary)]">
                      Closest Wins (Nearest Yellow → Green)
                    </div>
                    {closestWins.length > 0 ? (
                      <ul className="mt-2.5 space-y-2">
                        {closestWins.map(([id, row]) => {
                          const unit = INDICATOR_UNITS[id] ?? "";
                          return (
                            <li key={id} className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/70 bg-white px-3 py-2">
                              <button
                                type="button"
                                onClick={() => setSelectedInd(id)}
                                className="font-mono text-[11px] font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] hover:underline"
                              >
                                {id}
                              </button>
                              <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                                {fmtWithUnit(row.value, 2, unit)} →{" "}
                                <strong className="text-[var(--signal-green)]">
                                  {fmtToGreen(row.x_to_green, row.colour, unit)}
                                </strong>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="mt-2 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                        No Yellow indicators close to a Green flip in FY{result.rating.fy}. Use the Indicator Breakdown table above to review every gap.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Triggered Rule-Based Signal Callouts */}
              <ul className="space-y-2">
                {result.insights.map((ins, i) => (
                  <li key={`${ins.code}-${i}`} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                    <div className="flex items-center gap-2">
                      <SignalBadge
                        label={ins.severity}
                        tone={ins.severity === "critical" ? "red" : ins.severity === "attention" ? "yellow" : "neutral"}
                      />
                      <span className="font-semibold text-[var(--ink-primary)]">{ins.title}</span>
                    </div>
                    <p className="mt-1 text-[var(--ink-secondary)]">{ins.body}</p>
                  </li>
                ))}
              </ul>

              <p className="text-[10px] text-[var(--ink-muted)]">
                Focus pointers are derived strictly from FY{result.rating.fy} arithmetic gaps vs. the audited pharma benchmark — use them as analytical starting points, not credit or investment advice.
              </p>
            </div>
          </Card>
        </>
        );
      })()}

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
            <div className="mt-5 flex-1 space-y-4 overflow-y-auto text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-[var(--ink-secondary)] leading-relaxed">
                <strong className="text-[var(--ink-primary)]">Step 1 — Score each metric:</strong>{" "}
                each indicator is compared against its benchmark using tolerance <code>±τ</code>:
                <strong> +1</strong> if <code>gap &gt; +τ</code> (Green), <strong>0</strong> if inside{" "}
                <code>[−τ, +τ]</code> (Yellow), or <strong>−1</strong> if <code>gap &lt; −τ</code> (Red).
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-[11px]">
                  <thead className="border-b border-[var(--border-subtle)] font-sans text-[10px] uppercase text-[var(--ink-muted)]">
                    <tr>
                      <th className="py-2 pr-2">Indicator</th>
                      <th className="py-2 pr-2">Gap vs ±<span className="normal-case">τ</span></th>
                      <th className="py-2 pr-2">Colour</th>
                      <th className="py-2 text-right">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {activePillarMembers.map((m) => {
                      const ind = result?.rating.indicators[m.indicator];
                      const unit = INDICATOR_UNITS[m.indicator] ?? "";
                      const whyText =
                        ind?.flag === "debt_free"
                          ? "debt_free"
                          : ind?.flag === "loss_and_cash_burn"
                            ? "cash burn"
                            : ind?.tag === "leverage-driven"
                              ? "lev. cap"
                              : ind?.gap != null && ind?.tau != null
                                ? `${fmtGapWithUnit(ind.gap, 2, unit)} vs ±${ind.tau.toFixed(2)}${unit}`
                                : "—";
                      return (
                        <tr key={m.indicator}>
                          <td className="py-2 pr-2 font-semibold text-[var(--ink-primary)]">
                            {m.indicator}
                          </td>
                          <td className="py-2 pr-2 text-[10px] text-[var(--ink-secondary)]">
                            {whyText}
                          </td>
                          <td className="py-2 pr-2 font-sans">
                            <SignalBadge label={m.colour} tone={signalTone(m.colour)} />
                          </td>
                          <td className="py-2 text-right font-semibold">
                            {m.score > 0 ? `+${m.score}` : m.score}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Exact written-out arithmetic mean */}
              {activePillarMembers.length > 0 && (
                <div className="rounded-xl border border-blue-200/80 bg-[var(--accent-soft)] p-3.5 text-xs">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    Step 2 — Average the points
                  </div>
                  <div className="mt-1.5 font-mono text-xs text-[var(--ink-primary)]">
                    ({activePillarMembers.map((m) => (m.score > 0 ? `+${m.score}` : `${m.score}`)).join(" + ")}) ÷{" "}
                    {activePillarMembers.length} ={" "}
                    <strong>
                      {cleanZero(activePillarInfo.score, 2) > 0 ? "+" : ""}
                      {cleanZero(activePillarInfo.score, 2).toFixed(2)}
                    </strong>
                  </div>
                  {activePillarInfo.forced ? (
                    <div className="mt-1.5 text-[11px] font-medium text-[var(--signal-yellow)]">
                      Overridden by safety gate: <code>{activePillarInfo.forced}</code>
                    </div>
                  ) : activePillarInfo.gated ? (
                    <div className="mt-1.5 text-[11px] font-medium text-[var(--signal-yellow)]">
                      Capped at Yellow because a critical safety floor inside this pillar was breached.
                    </div>
                  ) : null}
                </div>
              )}

              {/* Step 3 — Pillar colour rule */}
              <div className="space-y-1.5 text-[11px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Step 3 — Pillar colour cutoffs
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center font-medium">
                  <div
                    className={`rounded-lg border px-2 py-1.5 ${
                      activePillarInfo.colour === "Red"
                        ? "border-red-300 bg-[var(--signal-red-bg)] text-[var(--signal-red)] ring-1 ring-red-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]"
                    }`}
                  >
                    <div className="font-mono text-[10px]">&lt; −0.50</div>
                    <div>Red</div>
                  </div>
                  <div
                    className={`rounded-lg border px-2 py-1.5 ${
                      activePillarInfo.colour === "Yellow"
                        ? "border-amber-300 bg-[var(--signal-yellow-bg)] text-[var(--signal-yellow)] ring-1 ring-amber-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]"
                    }`}
                  >
                    <div className="font-mono text-[10px]">−0.50 to +0.50</div>
                    <div>Yellow</div>
                  </div>
                  <div
                    className={`rounded-lg border px-2 py-1.5 ${
                      activePillarInfo.colour === "Green"
                        ? "border-teal-300 bg-[var(--signal-green-bg)] text-[var(--signal-green)] ring-1 ring-teal-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]"
                    }`}
                  >
                    <div className="font-mono text-[10px]">&gt; +0.50</div>
                    <div>Green</div>
                  </div>
                </div>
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
