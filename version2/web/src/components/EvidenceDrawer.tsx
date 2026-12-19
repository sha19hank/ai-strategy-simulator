"use client";

import { ShieldCheck, X } from "lucide-react";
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
        className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
      >
        <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
        Evidence &amp; Provenance
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/20 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div>
                <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                  Provenance &amp; Governance
                </h3>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  Reproducibility hashes &amp; display policy for this view
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                aria-label="Close evidence drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex-1 space-y-5 overflow-y-auto text-xs">
              <div className="flex flex-wrap gap-2">
                <SignalBadge
                  label={`Display mode: ${overview.cmie_display_mode}`}
                  tone={overview.cmie_display_mode === "full" ? "accent" : "neutral"}
                />
                <SignalBadge label={`Headline FY${overview.headline_fy}`} tone="green" />
                {overview.provisional_years.map((y) => (
                  <SignalBadge key={y} label={`FY${y} provisional (locked)`} tone="yellow" />
                ))}
              </div>

              <dl className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 font-mono text-[11px]">
                <div>
                  <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    Data snapshot version
                  </dt>
                  <dd className="mt-0.5 break-all text-[var(--ink-primary)]">
                    {overview.provenance.data_version}
                  </dd>
                </div>
                <div>
                  <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    Method version
                  </dt>
                  <dd className="mt-0.5 text-[var(--ink-primary)]">
                    {overview.provenance.method_version}
                  </dd>
                </div>
                <div>
                  <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    Rating spec SHA-256
                  </dt>
                  <dd className="mt-0.5 break-all text-[var(--ink-primary)]">
                    {overview.provenance.spec_hash}
                  </dd>
                </div>
                <div>
                  <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    Industry pack SHA-256
                  </dt>
                  <dd className="mt-0.5 break-all text-[var(--ink-primary)]">
                    {overview.provenance.pack_spec_hash}
                  </dd>
                </div>
              </dl>

              <div>
                <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Methodological Caveats
                </h4>
                <ul className="space-y-2 text-[var(--ink-secondary)]">
                  {overview.caveats.map((c) => (
                    <li
                      key={c}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 leading-relaxed"
                    >
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
