"use client";

import { ChevronDown, Info, X } from "lucide-react";
import { useState } from "react";

interface ChartExplainDrawerProps {
  title: string;
  takeaway: string;
  howToRead: string[];
  watchOut: string[];
  formula?: string;
}

/** Minimal ⓘ trigger keeping charts clean; opens full plain-English explanation on click. */
export function ChartExplainDrawer({
  title,
  takeaway,
  howToRead,
  watchOut,
  formula,
}: ChartExplainDrawerProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
        aria-label={`Explain ${title}`}
      >
        <Info className="h-3.5 w-3.5" /> Explain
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
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  Chart Guide
                </span>
                <h3 className="mt-0.5 text-base font-semibold text-[var(--ink-primary)]">{title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                aria-label="Close chart explanation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex-1 space-y-5 overflow-y-auto text-xs leading-relaxed">
              <div className="rounded-xl border border-blue-200/70 bg-[var(--accent-soft)] p-4">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  What this shows right now
                </div>
                <p className="mt-1.5 text-[var(--ink-primary)]">{takeaway}</p>
              </div>

              <div>
                <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  How to read it
                </h4>
                <ul className="space-y-1.5 text-[var(--ink-secondary)]">
                  {howToRead.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Watch out for
                </h4>
                <ul className="space-y-1.5 text-[var(--ink-secondary)]">
                  {watchOut.map((item) => (
                    <li
                      key={item}
                      className="rounded-lg border border-amber-200/70 bg-[var(--signal-yellow-bg)] px-3 py-2 text-[var(--ink-primary)]"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              {formula && (
                <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-semibold text-[var(--ink-secondary)]">
                    <span>Exact formula (for researchers)</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </summary>
                  <code className="mt-2 block font-mono text-[11px] text-[var(--ink-primary)]">
                    {formula}
                  </code>
                </details>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
