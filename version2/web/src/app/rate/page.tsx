"use client";

import { Download, FileText, FlaskConical, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ConfidenceBarChart } from "@/components/charts/ConfidenceBarChart";
import { TwoLevelAttributionChart } from "@/components/charts/TwoLevelAttributionChart";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { CompanyRatingResponse } from "@/lib/types";

function signalTone(colour: string): "green" | "yellow" | "red" | "neutral" {
  if (colour === "Green") return "green";
  if (colour === "Yellow") return "yellow";
  if (colour === "Red") return "red";
  return "neutral";
}

function RatePageInner() {
  const searchParams = useSearchParams();
  const initialSession = searchParams.get("session_id");

  const [sessionId, setSessionId] = useState<string | null>(initialSession);
  const [availableFys, setAvailableFys] = useState<number[]>([]);
  const [fy, setFy] = useState<number>(2025);
  const [y0, setY0] = useState<number | null>(null);
  const [result, setResult] = useState<CompanyRatingResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);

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

  async function loadDemo() {
    setBusy(true);
    setError(null);
    try {
      const demo = await api.createDemoSession();
      setSessionId(demo.session_id);
      setAvailableFys(demo.available_fys);
      const target = demo.available_fys.includes(2025)
        ? 2025
        : demo.available_fys[demo.available_fys.length - 1];
      const base = demo.available_fys.includes(2021) ? 2021 : demo.available_fys[0] ?? null;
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
      setSaveNote("Sign in on Privacy & Account first to save encrypted workspaces.");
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
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Company Rating</h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Benchmark signal breakdown, Monte-Carlo stability, confidence, and two-level ROE attribution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadDemo()}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Try DemoPharma sample
          </button>
          <Link
            href="/data-lab"
            className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium hover:border-[var(--border-strong)]"
          >
            Upload in Data Lab
          </Link>
        </div>
      </header>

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

      {!result && !busy && (
        <Card>
          <p className="py-6 text-sm text-[var(--ink-secondary)]">
            Load your validated upload from{" "}
            <Link href="/data-lab" className="font-medium text-[var(--accent)] underline">
              Data Lab
            </Link>{" "}
            or click <strong>Try DemoPharma sample</strong> above to run a full benchmark signal rating.
          </p>
        </Card>
      )}

      {busy && !result && <LoadingSkeleton />}

      {result && sessionId && (
        <>
          <div className="card-surface flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{result.company_name}</h2>
                <SignalBadge
                  label={`Overall: ${result.rating.overall}`}
                  tone={signalTone(result.rating.overall)}
                />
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
                {result.rating.partial.length > 0 && (
                  <SignalBadge label="Partial" tone="yellow" />
                )}
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                FY{result.rating.fy} · {result.accounting_basis} · {result.statement_status} ·{" "}
                {result.rating.basis} balance basis · benchmark {result.rating.benchmark_id}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={fy}
                onChange={(e) => {
                  const nextFy = Number(e.target.value);
                  setFy(nextFy);
                  void runRating(sessionId, nextFy, y0 && y0 < nextFy ? y0 : null);
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium"
              >
                {availableFys.map((y) => (
                  <option key={y} value={y}>
                    Target FY{y}
                  </option>
                ))}
              </select>

              <select
                value={y0 ?? ""}
                onChange={(e) => {
                  const nextY0 = e.target.value ? Number(e.target.value) : null;
                  setY0(nextY0);
                  void runRating(sessionId, fy, nextY0);
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="">No attribution base</option>
                {availableFys
                  .filter((y) => y < fy)
                  .map((y) => (
                    <option key={y} value={y}>
                      Base FY{y}
                    </option>
                  ))}
              </select>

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
                <FileText className="h-3.5 w-3.5" /> Print / PDF
              </a>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveToWorkspace()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)] disabled:opacity-50"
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

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Object.entries(result.rating.pillars).map(([name, info]) => (
              <div key={name} className="card-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold capitalize text-[var(--ink-secondary)]">
                    {name}
                  </span>
                  <SignalBadge label={info.colour} tone={signalTone(info.colour)} />
                </div>
                <div className="mt-2 font-mono text-2xl font-semibold">
                  {info.score >= 0 ? "+" : ""}
                  {info.score.toFixed(2)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--ink-muted)]">
                  {info.n} indicator(s){info.forced ? ` · ${info.forced}` : info.gated ? " · gated" : ""}
                </div>
              </div>
            ))}
          </div>

          <Card
            title="Indicator Breakdown & Monte-Carlo Stability"
            subtitle="Directional gap vs tolerance τ; stacked bar shows P(Green) / P(Yellow) / P(Red) across 4,000 draws."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <tr>
                    <th className="py-2 pr-3">Indicator</th>
                    <th className="py-2 pr-3">Value</th>
                    <th className="py-2 pr-3">Bench (B)</th>
                    <th className="py-2 pr-3">Gap</th>
                    <th className="py-2 pr-3">τ</th>
                    <th className="py-2 pr-3">Signal</th>
                    <th
                      className="w-40 cursor-help py-2 pr-3 underline decoration-dotted underline-offset-4"
                      title="P(Green) / P(Yellow) / P(Red): share of 4,000 stability stress-test draws staying in each colour — NOT the ratio's value."
                    >
                      Signal Stability
                    </th>
                    <th className="py-2">Δ to Green</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                  {Object.entries(result.rating.indicators).map(([id, row]) => {
                    const pG = (row.probs?.Green ?? 0) * 100;
                    const pY = (row.probs?.Yellow ?? 0) * 100;
                    const pR = (row.probs?.Red ?? 0) * 100;
                    return (
                      <tr key={id} className="hover:bg-[var(--bg-canvas)]">
                        <td className="py-2.5 pr-3 font-sans font-semibold">
                          {id}
                          {row.tag && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                              {row.tag}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          {row.display ?? (row.value != null ? row.value.toFixed(2) : "n/a")}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--ink-secondary)]">
                          {row.benchmark != null ? row.benchmark.toFixed(2) : "—"}
                        </td>
                        <td className="py-2.5 pr-3">
                          {row.gap != null ? `${row.gap >= 0 ? "+" : ""}${row.gap.toFixed(2)}` : "—"}
                        </td>
                        <td className="py-2.5 pr-3 text-[var(--ink-muted)]">
                          {row.tau != null ? row.tau.toFixed(3) : "—"}
                        </td>
                        <td className="py-2.5 pr-3 font-sans">
                          <SignalBadge label={row.colour} tone={signalTone(row.colour)} />
                        </td>
                        <td className="py-2.5 pr-3">
                          {Object.keys(row.probs || {}).length > 0 ? (
                            <div className="space-y-1">
                              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]" title={`Signal stability across 4,000 draws: Green ${pG.toFixed(0)}% / Yellow ${pY.toFixed(0)}% / Red ${pR.toFixed(0)}%`}>
                                <div style={{ width: `${pG}%` }} className="bg-[var(--signal-green)]" />
                                <div style={{ width: `${pY}%` }} className="bg-amber-500" />
                                <div style={{ width: `${pR}%` }} className="bg-[var(--signal-red)]" />
                              </div>
                              <div className="text-[10px] text-[var(--ink-muted)]">
                                {pG.toFixed(0)}% G · {pY.toFixed(0)}% Y · {pR.toFixed(0)}% R
                              </div>
                            </div>
                          ) : (
                            <span className="text-[var(--ink-muted)]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 text-[var(--ink-secondary)]">
                          {row.x_to_green != null
                            ? row.x_to_green === 0
                              ? "—"
                              : `${row.x_to_green > 0 ? "+" : ""}${row.x_to_green.toFixed(2)}`
                            : "—"}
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
            >
              <ConfidenceBarChart components={result.rating.confidence_components} />
            </Card>

            <Card
              title={
                result.two_level_attribution
                  ? `Two-Level ROE Attribution (FY${result.two_level_attribution.y0} → FY${result.two_level_attribution.y1})`
                  : "Two-Level ROE Attribution"
              }
              subtitle="Closing basis: separates industry-wide tailwinds from company-specific execution."
            >
              {result.two_level_attribution ? (
                <TwoLevelAttributionChart rows={result.two_level_attribution.rows} />
              ) : (
                <p className="py-8 text-xs text-[var(--ink-muted)]">
                  Select an earlier base year with positive ROE and DuPont factors to compute attribution.
                </p>
              )}
            </Card>
          </div>

          <Card title="Rule-Based Insights (Templates Only)" subtitle="Deterministic callouts — zero LLM text generation.">
            <ul className="space-y-2.5 text-xs">
              {result.insights.map((ins, i) => (
                <li
                  key={`${ins.code}-${i}`}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5"
                >
                  <div className="flex items-center gap-2">
                    <SignalBadge
                      label={ins.severity}
                      tone={
                        ins.severity === "critical"
                          ? "red"
                          : ins.severity === "attention"
                            ? "yellow"
                            : "neutral"
                      }
                    />
                    <span className="font-semibold text-[var(--ink-primary)]">{ins.title}</span>
                  </div>
                  <p className="mt-1.5 text-[var(--ink-secondary)]">{ins.body}</p>
                </li>
              ))}
            </ul>
          </Card>

          <footer className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 font-mono text-[11px] text-[var(--ink-muted)]">
            method={result.rating.method_version} · engine={result.rating.engine_version} · data=
            {result.rating.data_version} · dispersion={result.rating.dispersion_basis} · privacy=
            {result.rating.privacy_mode} · spec_hash={result.rating.spec_hash.slice(0, 16)}…
          </footer>
        </>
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
