"use client";

import { ChevronDown, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import type { IndustryOverview } from "@/lib/types";
import { SignalBadge } from "@/components/ui/SignalBadge";

export function EvidenceDrawer({ overview }: { overview: IndustryOverview }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
      >
        <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
        Data Source &amp; Credibility
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/20 backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div>
                <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                  Data Source &amp; Credibility
                </h3>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  Where these benchmark numbers come from and why you can verify them
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                aria-label="Close credibility drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex-1 space-y-5 overflow-y-auto text-xs leading-relaxed">
              <div className="flex flex-wrap gap-2">
                <SignalBadge label={`Audited through FY${overview.headline_fy}`} tone="green" />
                <SignalBadge
                  label={
                    overview.cmie_display_mode === "derived_only"
                      ? "Ratios only (raw data hidden)"
                      : "Full local view"
                  }
                  tone={overview.cmie_display_mode === "full" ? "accent" : "neutral"}
                />
                {overview.provisional_years.map((y) => (
                  <SignalBadge key={y} label={`FY${y} provisional`} tone="yellow" />
                ))}
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-[var(--ink-secondary)]">
                Every industry ratio is recomputed from raw CMIE corporate-sector sums and checked
                against 6 accounting identity gates before publishing. Version IDs below let two
                researchers confirm they used the <strong>exact same dataset and rating rules</strong>.
              </div>

              <div>
                <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Key Caveats
                </h4>
                <ul className="space-y-2 text-[var(--ink-secondary)]">
                  {overview.caveats.map((c) => (
                    <li
                      key={c}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
                    >
                      {c}
                    </li>
                  ))}
                </ul>
              </div>

              <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-semibold text-[var(--ink-secondary)]">
                  <span>Technical verification IDs (SHA-256)</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </summary>
                <dl className="mt-3 space-y-2.5 font-mono text-[10px]">
                  <div>
                    <dt className="font-sans text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                      Snapshot ID
                    </dt>
                    <dd className="break-all text-[var(--ink-primary)]">
                      {overview.provenance.data_version}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                      Rating rules version
                    </dt>
                    <dd className="text-[var(--ink-primary)]">
                      {overview.provenance.method_version}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                      Rating rules checksum
                    </dt>
                    <dd className="break-all text-[var(--ink-primary)]">
                      {overview.provenance.spec_hash}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                      Industry pack checksum
                    </dt>
                    <dd className="break-all text-[var(--ink-primary)]">
                      {overview.provenance.pack_spec_hash}
                    </dd>
                  </div>
                </dl>
              </details>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
