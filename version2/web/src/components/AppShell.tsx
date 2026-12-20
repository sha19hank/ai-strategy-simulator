"use client";

import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  Database,
  LayoutDashboard,
  LogIn,
  LogOut,
  Settings,
  ShieldCheck,
  Upload,
  User,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";

const TOKEN_STORAGE_KEY = "v2_dev_jwt";

const SIDEBAR_ITEMS = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/research", label: "Research", icon: Activity },
  { href: "/benchmarks", label: "Benchmarks", icon: BarChart3 },
  { href: "/methods", label: "Methods", icon: BookOpen },
  { href: "/coverage", label: "Coverage", icon: Database },
  { href: "/peers", label: "Peers", icon: Users },
  { href: "/data-lab", label: "Data Lab", icon: Upload },
  { href: "/rate", label: "Company Rating", icon: Building2 },
];

type OpenMenu = "industries" | "how" | "profile" | null;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setLoggedIn(Boolean(typeof window !== "undefined" && window.localStorage.getItem(TOKEN_STORAGE_KEY)));
  }, [pathname, openMenu]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const toggle = (menu: OpenMenu) => setOpenMenu((cur) => (cur === menu ? null : menu));

  const handleLogout = () => {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setLoggedIn(false);
    setOpenMenu(null);
    if (pathname.startsWith("/account")) router.push("/");
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* Slim Top Navbar — Dropdowns (Industries, How?, About) + Rightmost Profile Icon */}
      <header
        ref={headerRef}
        className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur sm:px-6"
      >
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5" onClick={() => setOpenMenu(null)}>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-xs font-bold text-white">
              V2
            </div>
            <div className="hidden sm:block">
              <div className="text-sm font-semibold leading-tight text-[var(--ink-primary)]">
                Strategy Simulator
              </div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Version 2
              </div>
            </div>
          </Link>

          <nav className="flex items-center gap-1 text-xs font-medium text-[var(--ink-secondary)]">
            {/* Industries Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggle("industries")}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                Industries <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {openMenu === "industries" && (
                <div className="absolute left-0 top-full mt-1.5 w-60 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-lg">
                  <Link
                    href="/overview"
                    onClick={() => setOpenMenu(null)}
                    className="block rounded-lg px-3 py-2 hover:bg-[var(--accent-soft)]"
                  >
                    <div className="text-xs font-semibold text-[var(--ink-primary)]">
                      Indian Pharmaceuticals
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      CMIE corporate sector · FY2017–FY2026
                    </div>
                  </Link>
                  <div className="mt-1 border-t border-[var(--border-subtle)] px-3 py-1.5 text-[10px] text-[var(--ink-muted)]">
                    Only Pharma is available right now. More sectors planned later.
                  </div>
                </div>
              )}
            </div>

            {/* How? Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggle("how")}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                How? <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {openMenu === "how" && (
                <div className="absolute left-0 top-full mt-1.5 w-60 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-lg">
                  <Link
                    href="/methods"
                    onClick={() => setOpenMenu(null)}
                    className="block rounded-lg px-3 py-2 hover:bg-[var(--accent-soft)]"
                  >
                    <div className="text-xs font-semibold text-[var(--ink-primary)]">Methods</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      How signals, τ bands &amp; safety gates work
                    </div>
                  </Link>
                  <Link
                    href="/benchmarks"
                    onClick={() => setOpenMenu(null)}
                    className="block rounded-lg px-3 py-2 hover:bg-[var(--accent-soft)]"
                  >
                    <div className="text-xs font-semibold text-[var(--ink-primary)]">Benchmarks</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Live industry reference values &amp; formulas
                    </div>
                  </Link>
                  <Link
                    href="/coverage"
                    onClick={() => setOpenMenu(null)}
                    className="block rounded-lg px-3 py-2 hover:bg-[var(--accent-soft)]"
                  >
                    <div className="text-xs font-semibold text-[var(--ink-primary)]">Data Coverage</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      T0–T3 tiers &amp; FY2026 provisional lock
                    </div>
                  </Link>
                </div>
              )}
            </div>

            {/* About Link */}
            <Link
              href="/#about"
              onClick={() => setOpenMenu(null)}
              className="rounded-lg px-2.5 py-1.5 transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              About
            </Link>
          </nav>
        </div>

        {/* Rightmost GitHub-style Profile Icon Dropdown (ONLY place for Privacy & Account!) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggle("profile")}
            aria-label="Profile and privacy menu"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            <User className="h-4 w-4" />
          </button>

          {openMenu === "profile" && (
            <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
              <div className="border-b border-[var(--border-subtle)] px-3 py-2">
                <div className="text-xs font-semibold text-[var(--ink-primary)]">
                  {loggedIn ? "Signed in (local)" : "Guest · Ephemeral mode"}
                </div>
                <div className="text-[10px] text-[var(--ink-muted)]">
                  {loggedIn ? "Saved workspaces enabled" : "Zero data saved on server"}
                </div>
              </div>
              <div className="py-1 text-xs">
                <Link
                  href="/account"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <User className="h-3.5 w-3.5" /> Profile &amp; Account
                </Link>
                <Link
                  href="/account#privacy"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Privacy &amp; Data
                </Link>
                <Link
                  href="/account#settings"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <Settings className="h-3.5 w-3.5" /> Settings
                </Link>
              </div>
              <div className="border-t border-[var(--border-subtle)] pt-1 text-xs">
                {loggedIn ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[var(--signal-red)] hover:bg-[var(--signal-red-bg)]"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Log out
                  </button>
                ) : (
                  <Link
                    href="/account"
                    onClick={() => setOpenMenu(null)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                  >
                    <LogIn className="h-3.5 w-3.5" /> Sign in
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Body: Left Option Wheel + Main Content */}
      <div className="flex flex-1 flex-col md:flex-row">
        <aside className="w-full shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] md:sticky md:top-14 md:h-[calc(100vh-3.5rem)] md:w-56 md:border-b-0 md:border-r">
          <nav className="flex gap-1 overflow-x-auto p-3 md:flex-col">
            {SIDEBAR_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex shrink-0 items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-xs font-medium transition-all ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] shadow-[inset_2px_0_0_var(--accent)]"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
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
    </div>
  );
}
