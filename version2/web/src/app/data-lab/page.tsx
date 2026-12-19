import { Upload } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";

export default function DataLabPlaceholderPage() {
  return (
    <div className="space-y-6">
      <header className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Data Lab</h1>
        <SignalBadge label="Scheduled: M6" tone="accent" />
      </header>
      <Card>
        <div className="flex flex-col items-start gap-4 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Upload className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Interactive Upload &amp; Unlock Ladder</h2>
            <p className="mt-1 max-w-xl text-sm text-[var(--ink-secondary)]">
              In M6 this workspace will connect the hardened CSV/XLSX parser, synonym auto-mapper,
              explicit unit/basis confirmation, and live evidence-unlock advisor directly to the M3
              privacy vault (Ephemeral default).
            </p>
          </div>
          <Link
            href="/coverage"
            className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            Download CSV templates in Coverage →
          </Link>
        </div>
      </Card>
    </div>
  );
}
