"use client";

import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  Database,
  LayoutDashboard,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard, badge: null },
  { href: "/research", label: "Research", icon: Activity, badge: null },
  { href: "/benchmarks", label: "Benchmarks", icon: BarChart3, badge: null },
  { href: "/peers", label: "Peers", icon: Users, badge: "Flagged" },
  { href: "/methods", label: "Methods", icon: BookOpen, badge: null },
  { href: "/coverage", label: "Coverage", icon: Database, badge: null },
  { href: "/data-lab", label: "Data Lab", icon: Upload, badge: null },
  { href: "/rate", label: "Company Rating", icon: Building2, badge: null },
  { href: "/account", label: "Privacy & Account", icon: ShieldCheck, badge: null },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="w-full shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r">
        <div className="flex h-16 items-center gap-2.5 border-b border-[var(--border-subtle)] px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-xs font-bold text-white">
            V2
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[var(--ink-primary)]">
              Strategy Simulator
            </div>
            <div className="truncate text-[10px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              India Pharma · Intelligence
            </div>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 md:flex-col">
          {NAV_ITEMS.map(({ href, label, icon: Icon, badge }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex shrink-0 items-center justify-between gap-2 rounded-[var(--radius-control)] px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {label}
                </span>
                {badge && (
                  <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--ink-muted)]">
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden border-t border-[var(--border-subtle)] p-4 text-[11px] leading-relaxed text-[var(--ink-muted)] md:mt-auto md:block">
          Benchmark signals only — not credit ratings or investment advice. FY2026 provisional data is
          withheld from ratings.
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
