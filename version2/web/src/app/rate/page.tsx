import { Building2 } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";

export default function RatePlaceholderPage() {
  return (
    <div className="space-y-6">
      <header className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Company Rating</h1>
        <SignalBadge label="Scheduled: M7" tone="accent" />
      </header>
      <Card>
        <div className="flex flex-col items-start gap-4 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold">BYO-Company Rating, Attribution &amp; PDF Report</h2>
            <p className="mt-1 max-w-xl text-sm text-[var(--ink-secondary)]">
              In M7 this page will render the indicator G/Y/R table, Monte-Carlo probability bars,
              distance-to-Green, 6-component confidence panel, two-level attribution, and exportable
              PDF report.
            </p>
          </div>
          <Link
            href="/benchmarks"
            className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            Inspect live FY2025 benchmark bands →
          </Link>
        </div>
      </Card>
    </div>
  );
}
