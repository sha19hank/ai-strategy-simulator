"use client";

import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Gauge,
  Mail,
  Shield,
  TrendingUp,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ConstellationCanvas } from "@/components/ui/ConstellationCanvas";
import { SignalBadge } from "@/components/ui/SignalBadge";

const FLOW_CARDS = [
  {
    id: "sector",
    step: "01",
    title: "Understand the Industry",
    summary: "See audited Indian Pharma profitability, leverage, margins, and market concentration across FY2017–FY2026.",
    detail:
      "Every industry ratio is computed directly from raw CMIE corporate-sector sums (formula parity) — never naive averages of company ratios. Incomplete years like FY2026 are clearly marked provisional and locked out of ratings.",
    href: "/overview",
    cta: "Open Industry Overview",
    icon: BarChart3,
  },
  {
    id: "upload",
    step: "02",
    title: "Bring Your Company",
    summary: "Upload a CSV or Excel statement — or try instant sample companies — in private Ephemeral mode.",
    detail:
      "No login required. Upload checks block macros, formulas, and unit mistakes automatically. Your numbers stay strictly in memory for 60 minutes (or save encrypted under Row-Level Security only if you sign in).",
    href: "/data-lab",
    cta: "Open Data Lab",
    icon: Upload,
  },
  {
    id: "rate",
    step: "03",
    title: "Get Signals & Explain Why",
    summary: "Receive Green / Yellow / Red benchmark signals with tolerance bands, confidence scores, and ROE attribution.",
    detail:
      "Rather than raw > / < cutoffs that flip on tiny noise, every ratio is judged against a statistically grounded tolerance buffer (τ). Two-level attribution splits ROE change into 'Industry moved' vs 'Company moved'.",
    href: "/rate",
    cta: "Rate a Company",
    icon: Building2,
  },
];

const PILLARS = [
  {
    name: "Profitability",
    icon: TrendingUp,
    tone: "text-[var(--signal-green)] bg-[var(--signal-green-bg)]",
    metrics: "ROE · PAT Margin · Operating Margin",
    note: "Are you earning strong core returns relative to the sector?",
  },
  {
    name: "Growth",
    icon: Activity,
    tone: "text-[var(--accent)] bg-[var(--accent-soft)]",
    metrics: "Sales Growth (YoY)",
    note: "Is revenue expanding faster than the matched-sample pharma baseline?",
  },
  {
    name: "Strength",
    icon: Shield,
    tone: "text-[var(--signal-yellow)] bg-[var(--signal-yellow-bg)]",
    metrics: "Debt/Equity · Interest Cover · Current Ratio",
    note: "Can the balance sheet absorb downturns safely? (Critical safety floors apply.)",
  },
  {
    name: "Efficiency",
    icon: Gauge,
    tone: "text-[var(--ink-primary)] bg-[var(--bg-subtle)]",
    metrics: "Asset Turnover · CFO/PAT · Inv & Rec Days",
    note: "How effectively do assets and working capital turn into real cash?",
  },
];

export default function LandingPage() {
  const [expanded, setExpanded] = useState<string>("sector");

  return (
    <div className="space-y-20 pb-12">
      {/* SECTION 01 — HERO + INTERACTIVE DOT NUCLEUS */}
      <section className="card-surface overflow-hidden p-8 sm:p-10">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2">
              <SignalBadge label="Version 2 · Indian Pharmaceuticals" tone="accent" />
              <SignalBadge label="No login required" tone="green" />
            </div>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-[var(--ink-primary)] sm:text-4xl">
              Clear, transparent benchmark intelligence for pharma strategy.
            </h1>
            <p className="max-w-lg text-sm leading-relaxed text-[var(--ink-secondary)]">
              Explore a decade of audited Indian pharmaceutical economics, bring your own financial
              statements privately, and see exactly where a company outperforms, lags, or relies on
              leverage — with zero black-box guesses.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/overview"
                className="inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent)] px-5 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-95"
              >
                Explore India Pharma <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/rate"
                className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                Try Company Rating
              </Link>
            </div>
          </div>

          <div className="relative h-64 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] sm:h-80 lg:col-span-6">
            <ConstellationCanvas />
            <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-medium text-[var(--ink-muted)] backdrop-blur">
              Move cursor to interact
            </span>
          </div>
        </div>
      </section>

      {/* SECTION 02 — INTERACTIVE FLOW CARDS + 4 PILLARS INTRO */}
      <section className="space-y-10">
        <div className="max-w-2xl">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            How it fits together
          </span>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Three steps from sector context to company insight
          </h2>
          <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
            Click any card below to expand how that stage works before jumping in.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {FLOW_CARDS.map((item) => {
            const Icon = item.icon;
            const isOpen = expanded === item.id;
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => setExpanded(item.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setExpanded(item.id);
                  }
                }}
                className={`card-surface flex cursor-pointer flex-col justify-between p-6 text-left transition-all ${
                  isOpen
                    ? "border-[var(--accent)] ring-1 ring-[var(--accent)]/20"
                    : "hover:border-[var(--border-strong)]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs font-semibold text-[var(--ink-muted)]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[var(--ink-primary)]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {item.summary}
                  </p>
                  {isOpen && (
                    <p className="mt-3 rounded-lg bg-[var(--bg-canvas)] p-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {item.detail}
                    </p>
                  )}
                </div>

                <Link
                  href={item.href}
                  onClick={(e) => e.stopPropagation()}
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  {item.cta} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Introduce the 4 Pillars here so they never feel sudden on /rate */}
        <div className="card-surface p-6 sm:p-8">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                The 4 Rating Pillars (Preview)
              </h3>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Every company rating groups 11 scored indicators into four equal-weight pillars. Each
                indicator earns Green (+1), Yellow (0), or Red (−1) inside its tolerance band (τ).
              </p>
            </div>
            <Link
              href="/methods"
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Read full rating rules →
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PILLARS.map((p) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.name}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4"
                >
                  <div className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${p.tone}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="mt-3 text-sm font-semibold text-[var(--ink-primary)]">{p.name}</div>
                  <div className="mt-1 font-mono text-[10px] text-[var(--ink-muted)]">{p.metrics}</div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">{p.note}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 03 — ABOUT & CONTACT */}
      <section id="about" className="scroll-mt-20 border-t border-[var(--border-subtle)] pt-12">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              About this project
            </span>
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
              Honest economics first. Privacy by default.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
              AI Strategy Simulator began as a multi-agent oligopoly simulator (Version 1, frozen for
              reproducibility). Version 2 grounds the platform in real Indian pharmaceutical corporate
              aggregates so researchers, investors, and founders can evaluate company performance
              against audited benchmarks transparently.
            </p>
            <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
              All signals are statistical benchmark comparisons — never credit ratings, audit opinions,
              or investment advice. Uploaded financial statements are processed strictly in ephemeral
              RAM by default and are never mixed into industry benchmarks or logs.
            </p>
          </div>

          <div className="card-surface space-y-4 p-6 lg:col-span-5">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">Contact &amp; Links</h3>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Built as an open research and strategy intelligence workspace. Have feedback on a
              metric, dataset, or sector you would like added next?
            </p>
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-secondary)]">
                <Mail className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Add your contact email or GitHub repo link here before launch.</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href="/methods"
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 font-medium hover:bg-[var(--bg-subtle)]"
                >
                  Methodology
                </Link>
                <Link
                  href="/coverage"
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 font-medium hover:bg-[var(--bg-subtle)]"
                >
                  Data &amp; Coverage
                </Link>
                <Link
                  href="/peers"
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 font-medium hover:bg-[var(--bg-subtle)]"
                >
                  Peer Roadmap
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
