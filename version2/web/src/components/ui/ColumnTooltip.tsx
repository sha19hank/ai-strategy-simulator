"use client";

import type { ReactNode } from "react";

interface ColumnTooltipProps {
  label: ReactNode;
  title: string;
  body: string;
  extra?: string;
  align?: "left" | "right";
}

/** Accessible hover/focus explanation popover for data table column headers. */
export function ColumnTooltip({
  label,
  title,
  body,
  extra,
  align = "left",
}: ColumnTooltipProps) {
  return (
    <span
      className="group relative inline-flex cursor-help items-center gap-1 outline-none"
      tabIndex={0}
    >
      <span className="underline decoration-[var(--border-strong)] decoration-dotted underline-offset-4 transition-colors group-hover:text-[var(--accent)] group-hover:decoration-[var(--accent)]">
        {label}
      </span>
      <span
        role="tooltip"
        className={`pointer-events-none invisible absolute top-full z-30 mt-2 w-72 rounded-xl border border-[var(--border-strong)] bg-white p-3 text-left font-sans text-[11px] font-normal normal-case tracking-normal text-[var(--ink-secondary)] opacity-0 shadow-lg transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100 ${
          align === "right" ? "right-0" : "left-0"
        }`}
      >
        <span className="block text-xs font-semibold text-[var(--ink-primary)]">{title}</span>
        <span className="mt-1 block leading-relaxed">{body}</span>
        {extra && (
          <span className="mt-1.5 block rounded-md bg-[var(--accent-soft)] px-2 py-1 font-mono text-[10px] text-[var(--accent)]">
            {extra}
          </span>
        )}
      </span>
    </span>
  );
}
