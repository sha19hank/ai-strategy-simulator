"use client";

import { AlertTriangle, ArrowRight, CheckCircle2, Download, Shield, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { api } from "@/lib/api";
import type {
  AdvisorResult,
  ColumnMapping,
  ValidateUploadResponse,
} from "@/lib/types";

const CANONICAL_OPTIONS = [
  "",
  "fy",
  "sales",
  "pat",
  "total_assets",
  "net_worth",
  "pbt",
  "finance_cost",
  "depreciation",
  "other_income",
  "income_tax",
  "exceptional_items",
  "total_borrowings",
  "current_assets",
  "current_liabilities",
  "inventories",
  "trade_receivables",
  "cash_and_bank",
  "cfo",
  "capex",
  "rd_expense",
  "employee_cost",
  "raw_material_cost",
  "power_fuel",
  "selling_distribution",
  "export_revenue",
];

const SEGMENTS = [
  { value: "", label: "Undeclared" },
  { value: "formulations_domestic", label: "Domestic Formulations" },
  { value: "formulations_export", label: "Export Formulations" },
  { value: "api", label: "API / Bulk Drugs" },
  { value: "cdmo_cro", label: "CDMO / CRO" },
  { value: "biologics", label: "Biologics & Biosimilars" },
  { value: "mixed", label: "Diversified / Mixed" },
];

export default function DataLabPage() {
  const [rows, setRows] = useState<Array<Record<string, string | number | null>>>([]);
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [advisor, setAdvisor] = useState<AdvisorResult | null>(null);
  const [validation, setValidation] = useState<ValidateUploadResponse | null>(null);
  const [dryRunOnly, setDryRunOnly] = useState(false);

  const [unit, setUnit] = useState("inr_million");
  const [basis, setBasis] = useState("standalone");
  const [status, setStatus] = useState("audited");
  const [segment, setSegment] = useState("");
  const [companyName, setCompanyName] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshAdvisor(nextMappings: ColumnMapping[], nYears: number) {
    const fields = nextMappings
      .map((m) => m.canonical_field)
      .filter((f): f is string => Boolean(f) && f !== "fy");
    try {
      const adv = await api.advise(fields, nYears);
      setAdvisor(adv);
    } catch {
      // keep previous advisor
    }
  }

  async function handleFileSelect(file: File | null, headersOnly: boolean) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setValidation(null);
    try {
      if (headersOnly && file.name.toLowerCase().endsWith(".csv")) {
        const text = await file.text();
        const firstLine = text.split(/\r?\n/)[0] ?? "";
        const headers = firstLine.split(",").map((h) => h.replace(/^"|"$/g, "").trim()).filter(Boolean);
        const res = await api.mapHeaders(headers);
        setMappings(res.mappings);
        setRows([]);
        setDryRunOnly(true);
        await refreshAdvisor(res.mappings, 3);
      } else {
        const res = await api.inspectFile(file);
        setMappings(res.mappings);
        setRows(res.rows);
        setAdvisor(res.advisor);
        setDryRunOnly(false);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function updateMapping(rawHeader: string, nextCanonical: string) {
    const next = mappings.map((m) =>
      m.raw_header === rawHeader
        ? { ...m, canonical_field: nextCanonical || null, match_type: "manual", confidence: nextCanonical ? 1 : 0 }
        : m
    );
    setMappings(next);
    await refreshAdvisor(next, rows.length || 3);
  }

  async function handleValidate() {
    setBusy(true);
    setError(null);
    try {
      const columnMap: Record<string, string> = {};
      for (const m of mappings) {
        if (m.canonical_field) columnMap[m.raw_header] = m.canonical_field;
      }
      const res = await api.validateData({
        rows,
        column_map: columnMap,
        unit,
        basis,
        statement_status: status,
        segment: segment || null,
        company_name: companyName.trim() || null,
      });
      setValidation(res);
      setAdvisor(res.advisor);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSession() {
    if (!validation?.session_id) return;
    setBusy(true);
    try {
      await api.deleteSession(validation.session_id);
      setValidation({ ...validation, session_id: null, ttl_seconds: null });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const completenessPct = advisor ? Math.round(advisor.estimated_completeness * 100) : 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Data Lab</h1>
            <SignalBadge label="Ephemeral default (60m RAM)" tone="green" />
          </div>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Upload CSV or XLSX statements, confirm column mapping and units, and unlock rating tiers safely.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href={api.templateUrl("minimum")}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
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

      <div className="flex items-center gap-2.5 rounded-xl border border-teal-200/70 bg-[var(--signal-green-bg)] px-4 py-3 text-xs text-[var(--signal-green)]">
        <Shield className="h-4 w-4 shrink-0" />
        <span>
          <strong>Privacy guarantee:</strong> Files are checked for macros, formulas, and injection;
          names and financial values are never logged or mixed into industry benchmarks.
        </span>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-[var(--signal-red-bg)] px-4 py-3 text-xs text-[var(--signal-red)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="1. Upload Statement (.csv or .xlsx)"
          subtitle="5 MB limit · static values only (no macros or formulas)."
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-6 text-center transition-colors hover:border-[var(--accent)]">
              <Upload className="h-5 w-5 text-[var(--accent)]" />
              <span className="mt-2 text-xs font-medium text-[var(--ink-primary)]">
                {busy ? "Processing..." : "Full inspect (CSV / XLSX)"}
              </span>
              <span className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                Parses &amp; auto-maps columns
              </span>
              <input
                type="file"
                accept=".csv,.xlsx"
                className="hidden"
                onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null, false)}
              />
            </label>

            <label className="flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-6 text-center transition-colors hover:border-[var(--accent)]">
              <Shield className="h-5 w-5 text-[var(--signal-green)]" />
              <span className="mt-2 text-xs font-medium text-[var(--ink-primary)]">
                Header-only dry run (CSV)
              </span>
              <span className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                Zero numbers leave your browser
              </span>
              <input
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null, true)}
              />
            </label>
          </div>
          {mappings.length > 0 && (
            <p className="mt-3 text-xs text-[var(--ink-muted)]">
              Loaded {mappings.length} columns{" "}
              {dryRunOnly ? "(header-only dry run — no rows sent)." : `across ${rows.length} fiscal years.`}
            </p>
          )}
        </Card>

        <Card
          title="Evidence-Unlock Ladder"
          subtitle="Live completeness estimate powered by engine.advise()."
        >
          {!advisor ? (
            <p className="py-6 text-xs text-[var(--ink-muted)]">
              Upload a CSV/XLSX (or run a header-only dry run) to preview unlocked pillars and the
              highest-value next fields to add.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="mb-1 flex justify-between text-xs font-medium">
                  <span>Estimated completeness</span>
                  <span className="font-mono">{completenessPct}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                    style={{ width: `${completenessPct}%` }}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <SignalBadge
                  label={advisor.overall_rateable ? "Overall rateable" : "Needs ≥ 3 pillars"}
                  tone={advisor.overall_rateable ? "green" : "yellow"}
                />
                {advisor.pillars_rateable.map((p) => (
                  <SignalBadge key={p} label={p} tone="accent" />
                ))}
              </div>
              {advisor.next_best_fields.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    Next highest-value fields
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                    {advisor.next_best_fields.map((f) => (
                      <span
                        key={f}
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5"
                      >
                        + {f}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {mappings.length > 0 && (
        <Card title="2. Confirm Column Mapping & Context" subtitle="Verify every mapped field, unit, basis, and statement status explicitly.">
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs">
              <span className="mb-1 block font-medium text-[var(--ink-secondary)]">Company label (optional)</span>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. DemoPharma"
                className="w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-medium text-[var(--ink-secondary)]">Unit</span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
              >
                <option value="inr_million">INR Million</option>
                <option value="inr_crore">INR Crore</option>
                <option value="inr_lakh">INR Lakh</option>
                <option value="inr_thousand">INR Thousand</option>
                <option value="inr">INR (Rupees)</option>
              </select>
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-medium text-[var(--ink-secondary)]">Basis</span>
              <select
                value={basis}
                onChange={(e) => setBasis(e.target.value)}
                className="w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
              >
                <option value="standalone">Standalone</option>
                <option value="consolidated">Consolidated</option>
              </select>
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-medium text-[var(--ink-secondary)]">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
              >
                <option value="audited">Audited</option>
                <option value="unaudited">Unaudited</option>
                <option value="provisional">Provisional</option>
              </select>
            </label>
            <label className="text-xs">
              <span className="mb-1 block font-medium text-[var(--ink-secondary)]">Segment</span>
              <select
                value={segment}
                onChange={(e) => setSegment(e.target.value)}
                className="w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
              >
                {SEGMENTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="py-2 pr-4">Uploaded Header</th>
                  <th className="py-2 pr-4">Mapped Canonical Field</th>
                  <th className="py-2">Match</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {mappings.map((m) => (
                  <tr key={m.raw_header}>
                    <td className="py-2 pr-4 font-mono text-[11px]">{m.raw_header}</td>
                    <td className="py-2 pr-4">
                      <select
                        value={m.canonical_field ?? ""}
                        onChange={(e) => void updateMapping(m.raw_header, e.target.value)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px]"
                      >
                        {CANONICAL_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt || "— ignore —"}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2">
                      <SignalBadge
                        label={m.match_type}
                        tone={
                          m.match_type === "exact"
                            ? "green"
                            : m.match_type === "synonym" || m.match_type === "manual"
                              ? "accent"
                              : "neutral"
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!dryRunOnly && (
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleValidate()}
                className="rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                {busy ? "Validating..." : "Validate & Create Ephemeral Session"}
              </button>
            </div>
          )}
        </Card>
      )}

      {validation && (
        <Card
          title="3. Data Quality Report"
          subtitle={`${validation.error_count} error(s), ${validation.warn_count} warning(s)`}
          action={
            validation.session_id ? (
              <button
                type="button"
                onClick={() => void handleDeleteSession()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-[var(--signal-red)] hover:bg-[var(--signal-red-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Wipe session
              </button>
            ) : undefined
          }
        >
          {validation.valid && validation.session_id && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-[var(--signal-green-bg)] px-4 py-3 text-xs text-[var(--signal-green)]">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                Ready for Company Rating — stored strictly in RAM (Ephemeral TTL).
              </span>
              <div className="flex items-center gap-2">
                <code className="rounded bg-white/80 px-2 py-0.5 font-mono text-[11px] text-[var(--ink-primary)]">
                  session: {validation.session_id.slice(0, 12)}…
                </code>
                <Link
                  href={`/rate?session_id=${encodeURIComponent(validation.session_id)}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                >
                  Rate this company <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {validation.issues.length === 0 ? (
            <p className="text-xs text-[var(--signal-green)]">Zero validation issues detected.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {validation.issues.map((iss, idx) => (
                <li
                  key={`${iss.code}-${iss.fy ?? "all"}-${idx}`}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <SignalBadge
                    label={iss.level}
                    tone={iss.level === "error" ? "red" : iss.level === "warn" ? "yellow" : "neutral"}
                  />
                  <code className="font-mono text-[11px] font-semibold">{iss.code}</code>
                  {iss.fy && <SignalBadge label={`FY${iss.fy}`} />}
                  <span className="text-[var(--ink-secondary)]">{iss.msg}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
