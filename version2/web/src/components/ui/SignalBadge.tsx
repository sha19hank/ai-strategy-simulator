type Tone = "green" | "yellow" | "red" | "neutral" | "accent";

const TONE_STYLES: Record<Tone, string> = {
  green: "bg-[var(--signal-green-bg)] text-[var(--signal-green)] border-teal-200/70",
  yellow: "bg-[var(--signal-yellow-bg)] text-[var(--signal-yellow)] border-amber-200/70",
  red: "bg-[var(--signal-red-bg)] text-[var(--signal-red)] border-red-200/70",
  neutral: "bg-[var(--signal-neutral-bg)] text-[var(--signal-neutral)] border-slate-200",
  accent: "bg-[var(--accent-soft)] text-[var(--accent)] border-blue-200/70",
};

export function SignalBadge({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${TONE_STYLES[tone]}`}
    >
      {label}
    </span>
  );
}
