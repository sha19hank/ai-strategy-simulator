"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import type { MetricGlossaryEntry } from "@/lib/glossary";

interface InteractiveKpiCardProps {
  value: string;
  hint?: string;
  badge?: string;
  entry: MetricGlossaryEntry;
}

/** Click-to-flip KPI card showing plain-English meaning and formula on the back. */
export function InteractiveKpiCard({ value, hint, badge, entry }: InteractiveKpiCardProps) {
  const [flipped, setFlipped] = useState(false);

  return (
    <button
      type="button"
      onClick={() => setFlipped((f) => !f)}
      className={`card-surface flex min-h-[126px] w-full flex-col justify-between p-4 text-left transition-all ${
        flipped
          ? "border-[var(--accent)] bg-[var(--accent-soft)]/50"
          : "hover:border-[var(--border-strong)]"
      }`}
    >
      {!flipped ? (
        <>
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">{entry.label}</span>
            {badge && (
              <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                {badge}
              </span>
            )}
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
            {value}
          </div>
          <div className="mt-1 flex w-full items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
            <span className="truncate">{hint}</span>
            <span className="shrink-0 text-[10px] font-medium text-[var(--accent)]">Tap for info</span>
          </div>
        </>
      ) : (
        <div className="space-y-1.5 text-[11px] leading-snug">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--ink-primary)]">{entry.label}</span>
            <RotateCcw className="h-3 w-3 shrink-0 text-[var(--accent)]" />
          </div>
          <p className="text-[var(--ink-secondary)]">{entry.short}</p>
          <code className="block rounded bg-white/80 px-2 py-1 font-mono text-[10px] text-[var(--ink-primary)]">
            {entry.formula}
          </code>
          <p className="text-[10px] text-[var(--ink-muted)]">{entry.directionHint}</p>
        </div>
      )}
    </button>
  );
}
