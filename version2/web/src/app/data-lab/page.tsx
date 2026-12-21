"use client";

import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Shield,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { api } from "@/lib/api";
import type {
  AdvisorResult,
  ColumnMapping,
  ValidateUploadResponse,
} from "@/lib/types";

const CANONICAL_OPTIONS = [
  "", "fy", "sales", "pat", "total_assets", "net_worth", "pbt", "finance_cost",
  "depreciation", "other_income", "income_tax", "exceptional_items", "total_borrowings",
  "current_assets", "current_liabilities", "inventories", "trade_receivables",
  "cash_and_bank", "cfo", "capex", "rd_expense", "employee_cost", "raw_material_cost",
  "power_fuel", "selling_distribution", "export_revenue",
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

const FIELD_UNLOCK_HINTS: Record<string, string> = {
  pbt: "Unlocks Interest Coverage, Tax Burden & 5-factor DuPont",
  finance_cost: "Unlocks Interest Coverage & Financial Strength pillar",
  depreciation: "Helps strip non-cash costs for Operating Margin",
  other_income: "Helps isolate core Operating Margin from treasury income",
  total_borrowings: "Unlocks Debt / Equity ratio",
  current_assets: "Unlocks Current Ratio liquidity check",
  current_liabilities: "Unlocks Current Ratio liquidity check",
  cfo: "Unlocks Cash Conversion (CFO/PAT) & cash-burn safety gate",
  inventories: "Unlocks Inventory Days",
  trade_receivables: "Unlocks Receivable Days",
  rd_expense: "Unlocks R&D intensity context vs pharma average",
};

const CORE_REQUIRED_FIELDS = ["fy", "sales", "pat", "total_assets", "net_worth"] as const;
const METADATA_COLUMNS = new Set([
  "company_name",
  "basis",
  "statement_status",
  "unit",
  "segment",
]);
const VALID_UNITS = new Set(["inr_million", "inr_crore", "inr_lakh", "inr_thousand", "inr"]);
const VALID_BASIS = new Set(["standalone", "consolidated"]);
const VALID_STATUS = new Set(["audited", "unaudited", "provisional"]);
const VALID_SEGMENTS = new Set([
  "formulations_domestic",
  "formulations_export",
  "api",
  "cdmo_cro",
  "biologics",
  "mixed",
]);
const CORE_PILLARS = ["profitability", "growth", "strength", "efficiency"] as const;

export default function DataLabPage() {
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, string | number | null>>>([]);
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [advisor, setAdvisor] = useState<AdvisorResult | null>(null);
  const [validation, setValidation] = useState<ValidateUploadResponse | null>(null);
  const [dryRunToggle, setDryRunToggle] = useState(false);
  const [dryRunActive, setDryRunActive] = useState(false);
  const [likelyTransposed, setLikelyTransposed] = useState(false);
  const [unitHintNote, setUnitHintNote] = useState<string | null>(null);
  const [autoMetaNote, setAutoMetaNote] = useState<string | null>(null);
  const [showMetaCols, setShowMetaCols] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");

  const [unit, setUnit] = useState("inr_million");
  const [basis, setBasis] = useState("standalone");
  const [status, setStatus] = useState("audited");
  const [segment, setSegment] = useState("");
  const [companyName, setCompanyName] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load optional user-saved local defaults from /account#settings (never overrides file auto-detection)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem("v2_user_prefs");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { unit?: string; basis?: string; segment?: string };
      if (parsed.unit && VALID_UNITS.has(parsed.unit)) setUnit(parsed.unit);
      if (parsed.basis && VALID_BASIS.has(parsed.basis)) setBasis(parsed.basis);
      if (typeof parsed.segment === "string" && (parsed.segment === "" || VALID_SEGMENTS.has(parsed.segment))) {
        setSegment(parsed.segment);
      }
    } catch {
      // ignore invalid prefs
    }
  }, []);

  async function refreshAdvisor(nextMappings: ColumnMapping[], nYears: number) {
    const fields = nextMappings
      .map((m) => m.canonical_field)
      .filter((f): f is string => Boolean(f) && f !== "fy");
    try {
      setAdvisor(await api.advise(fields, nYears));
    } catch {
      // keep previous advisor
    }
  }

  function applyInspectResult(res: {
    headers: string[];
    rows: Array<Record<string, string | number | null>>;
    mappings: ColumnMapping[];
    advisor: AdvisorResult;
    suggested_unit?: string | null;
    likely_transposed?: boolean;
  }) {
    setHeaders(res.headers);
    setRows(res.rows);
    setMappings(res.mappings);
    setAdvisor(res.advisor);
    setLikelyTransposed(Boolean(res.likely_transposed));
    setDryRunActive(false);
    if (res.suggested_unit) {
      setUnit(res.suggested_unit);
      setUnitHintNote(`Detected unit hint from header text: ${res.suggested_unit.replace("_", " ").toUpperCase()} (please confirm below).`);
    } else {
      setUnitHintNote(null);
    }
    // Auto-fill context fields when the spreadsheet includes metadata columns
    const first = res.rows[0];
    const detectedMeta: string[] = [];
    if (first) {
      const nameVal = first.company_name;
      if (typeof nameVal === "string" && nameVal.trim()) {
        setCompanyName(nameVal.trim());
        detectedMeta.push("company label");
      }
      const unitVal = typeof first.unit === "string" ? first.unit.trim().toLowerCase() : "";
      if (VALID_UNITS.has(unitVal)) {
        setUnit(unitVal);
        detectedMeta.push(`unit=${unitVal}`);
      }
      const basisVal = typeof first.basis === "string" ? first.basis.trim().toLowerCase() : "";
      if (VALID_BASIS.has(basisVal)) {
        setBasis(basisVal);
        detectedMeta.push(`basis=${basisVal}`);
      }
      const stVal = typeof first.statement_status === "string" ? first.statement_status.trim().toLowerCase() : "";
      if (VALID_STATUS.has(stVal)) {
        setStatus(stVal);
        detectedMeta.push(`status=${stVal}`);
      }
      const segVal = typeof first.segment === "string" ? first.segment.trim().toLowerCase() : "";
      if (VALID_SEGMENTS.has(segVal)) {
        setSegment(segVal);
        detectedMeta.push(`segment=${segVal}`);
      }
    }
    setAutoMetaNote(
      detectedMeta.length > 0
        ? `Auto-filled from your file: ${detectedMeta.join(", ")}.`
        : null
    );
  }

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setValidation(null);
    try {
      if (dryRunToggle && file.name.toLowerCase().endsWith(".csv")) {
        const text = await file.text();
        const firstLine = text.split(/\r?\n/)[0] ?? "";
        const hdrs = firstLine.split(",").map((h) => h.replace(/^"|"$/g, "").trim()).filter(Boolean);
        const res = await api.mapHeaders(hdrs);
        setHeaders(hdrs);
        setRows([]);
        setMappings(res.mappings);
        setDryRunActive(true);
        setLikelyTransposed(false);
        setUnitHintNote(null);
        await refreshAdvisor(res.mappings, 3);
      } else {
        applyInspectResult(await api.inspectFile(file));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePasteInspect() {
    if (!pasteText.trim()) return;
    setBusy(true);
    setError(null);
    setValidation(null);
    try {
      applyInspectResult(await api.inspectText(pasteText));
      setPasteOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTranspose() {
    if (!headers.length || !rows.length) return;
    setBusy(true);
    setError(null);
    try {
      applyInspectResult(await api.transposeTable(headers, rows));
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
  const mappedSet = new Set(
    mappings.map((m) => m.canonical_field).filter((f): f is string => Boolean(f))
  );
  const missingCore = CORE_REQUIRED_FIELDS.filter((f) => !mappedSet.has(f));
  const metaMappings = mappings.filter((m) =>
    METADATA_COLUMNS.has(m.raw_header.trim().toLowerCase())
  );
  const visibleMappings = showMetaCols
    ? mappings
    : mappings.filter((m) => !METADATA_COLUMNS.has(m.raw_header.trim().toLowerCase()));
  const mappedFinCount = visibleMappings.filter((m) => Boolean(m.canonical_field)).length;
  const isSingleYear = !dryRunActive && rows.length === 1;
  const hasSingleYrStrength =
    mappedSet.has("total_borrowings") ||
    (mappedSet.has("current_assets") && mappedSet.has("current_liabilities")) ||
    (mappedSet.has("pbt") && mappedSet.has("finance_cost"));

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Data Lab</h1>
          <SignalBadge label="Private Ephemeral Mode (60m RAM)" tone="green" />
        </div>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Upload a CSV/Excel statement (or paste from Excel), confirm column mapping &amp; units, and unlock your company rating.
        </p>
      </header>

      <div className="flex items-center gap-2.5 rounded-xl border border-teal-200/70 bg-[var(--signal-green-bg)] px-4 py-2.5 text-xs text-[var(--signal-green)]">
        <Shield className="h-4 w-4 shrink-0" />
        <span>
          Macros, formulas, and injection are blocked automatically. Names and numbers are never logged or added to industry benchmarks.
        </span>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-[var(--signal-red-bg)] px-4 py-3 text-xs text-[var(--signal-red)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Exact 2-card top layout matching sketch: [ Upload ] | [ CSV Format: minimum / full ] */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="1. Upload Your Statement"
          subtitle="Accepts .csv or .xlsx up to 5 MB (static values, no macros/formulas)."
        >
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-8 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/40">
            <Upload className="h-6 w-6 text-[var(--accent)]" />
            <span className="mt-2.5 text-sm font-medium text-[var(--ink-primary)]">
              {busy ? "Inspecting file..." : "Drop CSV / XLSX or click to browse"}
            </span>
            <span className="mt-1 text-[11px] text-[var(--ink-muted)]">
              Works with messy headers, FY columns, and negative numbers
            </span>
            <input
              type="file"
              accept=".csv,.xlsx"
              className="hidden"
              onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
            />
          </label>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={dryRunToggle}
                onChange={(e) => setDryRunToggle(e.target.checked)}
                className="rounded accent-[var(--accent)]"
              />
              <span title="Reads ONLY the CSV column names inside your browser without uploading any financial numbers.">
                Privacy dry-run (CSV headers only)
              </span>
            </label>

            <button
              type="button"
              onClick={() => setPasteOpen((o) => !o)}
              className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              {pasteOpen ? "Hide paste box" : "Paste from Excel"}
            </button>
          </div>

          {pasteOpen && (
            <div className="mt-3 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={"fy\tsales\tpat\ttotal_assets\tnet_worth\n2024\t1000\t120\t1500\t900\n2025\t1150\t145\t1650\t1020"}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-white p-2 font-mono text-[11px]"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePasteInspect()}
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
              >
                Inspect pasted table
              </button>
            </div>
          )}
        </Card>

        <Card
          title="CSV Formats & Templates"
          subtitle="Start with the core starter columns (T0) and add extra layers inside the same spreadsheet whenever you have them."
        >
          <div className="space-y-3">
            <a
              href={api.templateUrl("minimum")}
              className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 transition-colors hover:border-[var(--accent)]"
            >
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-[var(--signal-green)]" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--ink-primary)]">minimum.csv</span>
                    <SignalBadge label="T0 only" tone="green" />
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                    Just <strong>4 numbers per year</strong> (sales, PAT, total assets, net worth). Enough for 3 pillars and a quick partial rating.
                  </p>
                </div>
              </div>
              <Download className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
            </a>

            <a
              href={api.templateUrl("full")}
              className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 transition-colors hover:border-[var(--accent)]"
            >
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--ink-primary)]">full.csv</span>
                    <SignalBadge label="T0 + T1 + T2 + T3" tone="accent" />
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                    All <strong>24 financial fields</strong> in one file. Unlocks Financial Strength, cash quality, R&amp;D context, and highest confidence.
                  </p>
                </div>
              </div>
              <Download className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
            </a>
          </div>
          <p className="mt-3 text-[11px] text-[var(--ink-muted)]">
            Anything in between works too — just start with T0 and add extra columns whenever you have them.
          </p>
        </Card>
      </div>

      {/* Auto-detection helper banners */}
      {likelyTransposed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-[var(--signal-yellow-bg)] px-4 py-3 text-xs text-[var(--ink-primary)]">
          <span>
            <strong>Transposed layout detected:</strong> your columns look like fiscal years (metrics as rows, like Screener/Annual Report exports).
          </span>
          <button
            type="button"
            onClick={() => void handleTranspose()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" /> Flip rows &amp; columns
          </button>
        </div>
      )}

      {unitHintNote && (
        <div className="rounded-xl border border-blue-200/80 bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--ink-primary)]">
          {unitHintNote}
        </div>
      )}

      {autoMetaNote && (
        <div className="rounded-xl border border-teal-200/70 bg-[var(--signal-green-bg)]/70 px-4 py-2.5 text-xs text-[var(--signal-green)]">
          {autoMetaNote}
        </div>
      )}

      {/* Single-year / newly started company guidance */}
      {isSingleYear && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${
            hasSingleYrStrength
              ? "border-blue-200/80 bg-[var(--accent-soft)] text-[var(--ink-primary)]"
              : "border-amber-200 bg-[var(--signal-yellow-bg)] text-[var(--ink-primary)]"
          }`}
        >
          {hasSingleYrStrength ? (
            <>
              <strong>Single-year company mode (1 FY):</strong> You can validate and get a real{" "}
              <strong>Overall rating</strong> right now using <strong>closing balances</strong>{" "}
              across Profitability, Strength &amp; Efficiency. <em>Growth (YoY)</em> unlocks once
              you add a 2nd fiscal year.
            </>
          ) : (
            <>
              <strong>Newly started company (1 FY · T0 only):</strong> You can still validate and
              inspect <code>ROE</code>, <code>PAT Margin</code> &amp; <code>Asset Turnover</code> on
              a closing basis — though the overall signal needs at least <strong>3 pillars</strong>.
              To unlock an overall G/Y/R signal with just 1 year of data, add{" "}
              <code>total_borrowings</code>, <code>current_assets</code> /{" "}
              <code>current_liabilities</code>, or <code>pbt</code> + <code>finance_cost</code> to
              enable the <strong>Strength</strong> pillar.
            </>
          )}
        </div>
      )}

      {/* Smart Actionable Unlock Panel — ONLY shown once a file/dry-run is loaded! */}
      {mappings.length > 0 && advisor && (
        <Card
          title="What Your Data Unlocks"
          subtitle={
            dryRunActive
              ? "Header-only dry run — zero numbers left your browser."
              : `Mapped across ${rows.length} fiscal year(s)${isSingleYear ? " (closing basis)" : ""}.`
          }
          action={
            <SignalBadge
              label={advisor.overall_rateable ? `${completenessPct}% complete · Rateable` : "Needs T0 core fields"}
              tone={advisor.overall_rateable ? "green" : "yellow"}
            />
          }
        >
          <div className="space-y-4">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${completenessPct}%` }}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {CORE_PILLARS.map((pl) => {
                const unlocked = advisor.pillars_rateable.includes(pl);
                return (
                  <SignalBadge
                    key={pl}
                    label={`${pl.charAt(0).toUpperCase()}${pl.slice(1)}${unlocked ? " ✓" : ""}`}
                    tone={unlocked ? "green" : "neutral"}
                  />
                );
              })}
            </div>

            {advisor.next_best_fields.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {advisor.next_best_fields.slice(0, 3).map((f) => (
                  <div
                    key={f}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <code className="font-mono font-semibold text-[var(--accent)]">+ {f}</code>
                    <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                      {FIELD_UNLOCK_HINTS[f] ?? "Increases indicator coverage & confidence."}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Column Mapping & Context Confirmation */}
      {mappings.length > 0 && (
        <Card
          title="2. Confirm Column Mapping & Context"
          subtitle="Check every suggested column match, unit, basis, and status before validating."
          action={
            <div className="flex items-center gap-2">
              <SignalBadge label={`${mappedFinCount} / ${visibleMappings.length} mapped`} tone={missingCore.length === 0 ? "green" : "yellow"} />
              {metaMappings.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowMetaCols((v) => !v)}
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  {showMetaCols ? "Hide metadata cols" : `Show ${metaMappings.length} metadata col(s)`}
                </button>
              )}
            </div>
          }
        >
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
                {visibleMappings.map((m) => (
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

          {!dryRunActive && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
              <div className="text-xs">
                {missingCore.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--signal-yellow)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Map required field(s) to unlock Validate:{" "}
                    <code className="font-mono font-semibold">
                      {missingCore.join(", ")}
                    </code>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--signal-green)]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    All 5 core fields mapped (fy + T0) — ready to validate.
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={busy || missingCore.length > 0}
                onClick={() => void handleValidate()}
                className="rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busy ? "Validating..." : "Validate & Prepare Rating"}
              </button>
            </div>
          )}
        </Card>
      )}

      {validation && (
        <Card
          title="3. Data Quality Report"
          subtitle={`${validation.error_count} error(s), ${validation.warn_count} warning(s)${isSingleYear ? " · Single-year closing basis" : ""}`}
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
                Checks passed — ready to rate (partial rating is completely fine if some optional fields are missing).
              </span>
              <Link
                href={`/rate?session_id=${encodeURIComponent(validation.session_id)}`}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
              >
                Rate this company <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {validation.issues.length === 0 ? (
            <p className="text-xs text-[var(--signal-green)]">Zero validation issues detected.</p>
          ) : (
            <div className="space-y-3">
              {validation.error_count > 0 && (
                <p className="text-xs text-[var(--signal-red)]">
                  Fix the error(s) below in your column mapping or source spreadsheet, then click <strong>Validate &amp; Prepare Rating</strong> again.
                </p>
              )}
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
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
