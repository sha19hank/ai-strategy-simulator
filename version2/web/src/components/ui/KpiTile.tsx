interface KpiTileProps {
  label: string;
  value: string;
  hint?: string;
  badge?: string;
}

export function KpiTile({ label, value, hint, badge }: KpiTileProps) {
  return (
    <div className="card-surface flex flex-col justify-between p-4 transition-colors hover:border-[var(--border-strong)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--ink-secondary)]">{label}</span>
        {badge && (
          <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
        {value}
      </div>
      {hint && <div className="mt-1 text-[11px] text-[var(--ink-muted)]">{hint}</div>}
    </div>
  );
}
