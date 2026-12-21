"use client";

import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Gauge,
  Mail,
  Send,
  Shield,
  Star,
  TrendingUp,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { ConstellationCanvas } from "@/components/ui/ConstellationCanvas";
import { SignalBadge } from "@/components/ui/SignalBadge";

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "feedback@strategysimulator.app";

const FLOW_CARDS = [
  {
    id: "sector",
    step: "01",
    title: "Understand the Industry",
    summary:
      "Explore audited Indian Pharma profitability, leverage, margins, and market concentration across FY2017–FY2026.",
    highlights: [
      "13 audited sector ratios with trend & zoom charts",
      "Formula parity from raw CMIE sums (no naive averages)",
      "Macro regime breaks & FY2026 provisional locked out",
    ],
    detail:
      "Every industry ratio is computed directly from raw CMIE corporate-sector totals rather than unweighted averages of firm ratios. Incomplete years like FY2026 (low coverage) are visually hatched and locked out of company ratings automatically.",
    href: "/overview",
    cta: "Open Industry Overview",
    secondary: { href: "/research", label: "Explore charts" },
    icon: BarChart3,
  },
  {
    id: "upload",
    step: "02",
    title: "Bring Your Company",
    summary:
      "Upload your CSV or Excel financial statements in the required T0–T3 format — we auto-map, clean, and validate every column.",
    highlights: [
      "Download ready-to-fill minimum (T0) or full (T0–T3) templates",
      "Auto-maps column names, converts units & flips transposed sheets",
      "Blocks formula injection; stays 60 min in private RAM only",
    ],
    detail:
      "Start with just 4 core fields (Sales, PAT, Total Assets, Net Worth) for a T0 partial check, or upload the full statement pack to unlock all 11 scored indicators. Nothing is stored on disk unless you sign in and click Save.",
    href: "/data-lab",
    cta: "Open Data Lab",
    secondary: { href: "/coverage", label: "See T0–T3 formats" },
    icon: Upload,
  },
  {
    id: "rate",
    step: "03",
    title: "Get Signals & Explain Why",
    summary:
      "Turn validated statements into transparent Green / Yellow / Red benchmark signals with full decision traces and exports.",
    highlights: [
      "Graded against tolerance band (±τ) — no jittery raw cutoffs",
      "Safety gates & leverage caps shown step-by-step",
      "6-check confidence, ΔROE split & print-ready PDF / CSV",
    ],
    detail:
      "Every pillar card and indicator row opens live math: exact τ calculation, stability draws across 4,000 stress tests, and Two-Level ROE Attribution splitting 'Industry moved' vs 'Company moved'. Try 5 instant sample companies with zero upload.",
    href: "/rate",
    cta: "Rate a Company",
    secondary: { href: "/methods", label: "Read rating rules" },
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

const FEEDBACK_TAGS = ["Feedback", "Review", "Metric / Bug", "New Sector"] as const;

export default function LandingPage() {
  const [expanded, setExpanded] = useState<string>("sector");

  // Feedback & Review card state
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<string>("Feedback");
  const [stars, setStars] = useState<number>(0);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    mailto: string;
    category: string;
    email: string;
  } | null>(null);

  const activeFlow = FLOW_CARDS.find((c) => c.id === expanded) ?? FLOW_CARDS[0];

  function handleFeedbackSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedMsg = message.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setFormError("Please enter a valid email address so we can reply.");
      return;
    }
    if (trimmedMsg.length < 6) {
      setFormError("Please write a short message or review (at least 6 characters).");
      return;
    }
    setFormError(null);
    const subject = `[Strategy Simulator V2 · ${category}]${stars ? ` (${stars}/5)` : ""}`;
    const body = `From: ${trimmedEmail}\nType: ${category}${stars ? `\nRating: ${stars}/5 stars` : ""}\n\n${trimmedMsg}`;
    const mailto = `mailto:${encodeURIComponent(CONTACT_EMAIL)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSubmitted({ mailto, category, email: trimmedEmail });
  }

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

      {/* SECTION 02 — RICH BALANCED 3-STEP FLOW CARDS + 4 PILLARS INTRO */}
      <section className="space-y-6">
        <div className="max-w-2xl">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            How it fits together
          </span>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Three steps from sector context to company insight
          </h2>
          <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
            Click any card to read how that stage works under the hood, or jump straight in.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {FLOW_CARDS.map((item) => {
            const Icon = item.icon;
            const isActive = expanded === item.id;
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
                className={`card-surface flex h-full cursor-pointer flex-col justify-between p-6 text-left transition-all ${
                  isActive
                    ? "border-[var(--accent)] bg-gradient-to-b from-[var(--accent-soft)]/55 to-white shadow-sm ring-1 ring-[var(--accent)]/20"
                    : "hover:border-[var(--border-strong)] hover:shadow-sm"
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                        isActive
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--accent-soft)] text-[var(--accent)]"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                        isActive
                          ? "bg-[var(--accent)]/10 text-[var(--accent)]"
                          : "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                      }`}
                    >
                      Step {item.step}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {item.summary}
                    </p>
                  </div>

                  {/* Always-visible mini visual strip per step so no card feels empty */}
                  {item.id === "sector" && (
                    <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-white/85 px-3 py-2 font-mono text-[10px] text-[var(--ink-secondary)]">
                      <span className="font-semibold text-[var(--accent)]">FY17</span>
                      <span className="h-px flex-1 bg-gradient-to-r from-[var(--accent)] via-blue-400 to-amber-400" />
                      <span className="font-semibold text-[var(--ink-primary)]">FY25</span>
                      <span className="rounded bg-[var(--signal-yellow-bg)] px-1.5 py-0.5 font-sans font-semibold text-[var(--signal-yellow)]">
                        FY26 locked
                      </span>
                    </div>
                  )}
                  {item.id === "upload" && (
                    <div className="flex items-center justify-between gap-1 rounded-lg border border-[var(--border-subtle)] bg-white/85 px-2.5 py-2 text-[10px] font-semibold text-[var(--ink-secondary)]">
                      <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[var(--accent)]">CSV/XLSX</span>
                      <span className="text-[var(--ink-muted)]">→</span>
                      <span>Map</span>
                      <span className="text-[var(--ink-muted)]">→</span>
                      <span>Validate</span>
                      <span className="text-[var(--ink-muted)]">→</span>
                      <span className="text-[var(--signal-green)]">RAM</span>
                    </div>
                  )}
                  {item.id === "rate" && (
                    <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-white/85 px-3 py-2 text-[10px] font-semibold">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[var(--signal-green)]">
                          <span className="h-2 w-2 rounded-full bg-[var(--signal-green)]" /> G
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--signal-yellow)]">
                          <span className="h-2 w-2 rounded-full bg-amber-500" /> Y
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--signal-red)]">
                          <span className="h-2 w-2 rounded-full bg-[var(--signal-red)]" /> R
                        </span>
                      </div>
                      <span className="font-mono text-[var(--ink-muted)]">±τ · PDF · CSV</span>
                    </div>
                  )}

                  <ul className="space-y-1.5 text-[11px] leading-snug text-[var(--ink-secondary)]">
                    {item.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3.5">
                  <Link
                    href={item.href}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
                  >
                    {item.cta} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href={item.secondary.href}
                    onClick={(e) => e.stopPropagation()}
                    className="text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:underline"
                  >
                    {item.secondary.label}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {/* Full-width detail strip for the selected step (keeps all 3 cards balanced) */}
        <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-blue-200/70 bg-[var(--accent-soft)]/65 px-5 py-4">
          <div className="max-w-3xl space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              Step {activeFlow.step} deep-dive · {activeFlow.title}
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink-primary)]">{activeFlow.detail}</p>
          </div>
          <Link
            href={activeFlow.href}
            className="shrink-0 rounded-full bg-[var(--accent)] px-4 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-95"
          >
            {activeFlow.cta} →
          </Link>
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

      {/* SECTION 03 — ABOUT & INTERACTIVE BLUE FEEDBACK/CONTACT CARD */}
      <section id="about" className="scroll-mt-20 border-t border-[var(--border-subtle)] pt-12">
        <div className="grid items-start gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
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
            <div className="flex flex-wrap gap-2 pt-2 text-xs">
              <Link
                href="/methods"
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                Methodology
              </Link>
              <Link
                href="/coverage"
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                Data &amp; Coverage
              </Link>
              <Link
                href="/peers"
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                Peer Roadmap
              </Link>
            </div>
          </div>

          {/* Site-blue Feedback & Contact Card (no GitHub mention) */}
          <div className="overflow-hidden rounded-2xl border border-blue-200/80 bg-white shadow-md lg:col-span-6">
            <div
              className="relative px-6 py-5 text-white"
              style={{
                background:
                  "linear-gradient(135deg, #1d4ed8 0%, #1e40af 58%, #1e3a8a 100%)",
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 20% 25%, #fff 1.2px, transparent 1.3px), radial-gradient(circle at 80% 70%, #fff 1.2px, transparent 1.3px), radial-gradient(circle at 60% 20%, #fff 1px, transparent 1.1px)",
                  backgroundSize: "72px 72px",
                }}
              />
              <div className="relative flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-50 backdrop-blur">
                    <Mail className="h-3 w-3" /> Contact &amp; Feedback
                  </div>
                  <h3 className="mt-2.5 text-lg font-semibold tracking-tight">
                    Send Feedback or a Review
                  </h3>
                  <p className="mt-0.5 text-xs text-blue-100">
                    Share your thoughts on a metric, spot a bug, or suggest the next sector.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6">
              {submitted ? (
                <div className="space-y-4 py-2 text-xs">
                  <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-[var(--accent-soft)] p-4">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-[var(--ink-primary)]">
                        Ready to send your {submitted.category.toLowerCase()}!
                      </div>
                      <p className="text-[var(--ink-secondary)]">
                        Your message from <strong>{submitted.email}</strong> is drafted cleanly.
                        Click below to open it directly in your email app.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={submitted.mailto}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95"
                    >
                      <Mail className="h-3.5 w-3.5" /> Open in Email App
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(null);
                        setMessage("");
                        setStars(0);
                      }}
                      className="rounded-[var(--radius-control)] border border-[var(--border-strong)] px-4 py-2 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      Write another
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleFeedbackSubmit} className="space-y-4 text-xs">
                  <div>
                    <label
                      htmlFor="fb-email"
                      className="mb-1 block font-semibold text-[var(--ink-primary)]"
                    >
                      Your email
                    </label>
                    <input
                      id="fb-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {FEEDBACK_TAGS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setCategory(tag)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            category === tag
                              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                          }`}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-0.5" aria-label="Optional rating">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setStars((cur) => (cur === n ? 0 : n))}
                          aria-label={`Rate ${n} out of 5`}
                          className="p-0.5 transition-transform hover:scale-110"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              n <= stars
                                ? "fill-amber-400 text-amber-400"
                                : "text-[var(--border-strong)]"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="fb-msg"
                      className="mb-1 block font-semibold text-[var(--ink-primary)]"
                    >
                      Feedback or review
                    </label>
                    <textarea
                      id="fb-msg"
                      rows={3}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="What worked well? What felt confusing? Which sector or feature would you like next?"
                      className="w-full resize-none rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15"
                    />
                  </div>

                  {formError && (
                    <div className="rounded-lg border border-red-200 bg-[var(--signal-red-bg)] px-3 py-2 text-[11px] text-[var(--signal-red)]">
                      {formError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      Direct: <span className="font-medium text-[var(--accent)]">{CONTACT_EMAIL}</span>
                    </span>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95"
                    >
                      <Send className="h-3.5 w-3.5" /> Send Feedback
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
