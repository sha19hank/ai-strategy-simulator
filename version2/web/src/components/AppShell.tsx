"use client";

import {
  ChevronDown,
  LogIn,
  LogOut,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import OptionWheel from "@/components/ui/OptionWheel";

const TOKEN_STORAGE_KEY = "v2_dev_jwt";

const WHEEL_ROUTES = [
  { href: "/overview", label: "Overview" },
  { href: "/research", label: "Research" },
  { href: "/benchmarks", label: "Benchmarks" },
  { href: "/methods", label: "Methods" },
  { href: "/coverage", label: "Coverage" },
  { href: "/peers", label: "Peers" },
  { href: "/data-lab", label: "Data Lab" },
  { href: "/rate", label: "Rating" },
];

type OpenMenu = "industries" | "how" | "profile" | null;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  const activeWheelIdx = Math.max(
    0,
    WHEEL_ROUTES.findIndex((r) => pathname === r.href || pathname.startsWith(`${r.href}/`))
  );

  useEffect(() => {
    setLoggedIn(
      Boolean(typeof window !== "undefined" && window.localStorage.getItem(TOKEN_STORAGE_KEY))
    );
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
      {/* Top Bar: Brand left | Centered Floating Translucent Pill Nav | Profile icon right */}
      <header
        ref={headerRef}
        className="sticky top-0 z-40 mx-auto grid h-16 w-full max-w-[1440px] grid-cols-3 items-center px-4 sm:px-6 lg:px-8 pointer-events-none"
      >
        {/* Brand */}
        <div className="pointer-events-auto justify-self-start">
          <Link
            href="/"
            onClick={() => setOpenMenu(null)}
            className="inline-flex items-center gap-2.5 rounded-full border border-[var(--border-subtle)]/80 bg-white/75 px-3 py-1.5 shadow-sm backdrop-blur-md transition-colors hover:bg-white/95"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-white">
              V2
            </div>
            <span className="hidden text-xs font-semibold text-[var(--ink-primary)] sm:inline">
              Strategy Simulator
            </span>
          </Link>
        </div>

        {/* Centered Floating Translucent Navbar Pill */}
        <nav className="pointer-events-auto relative flex items-center justify-center gap-0.5 justify-self-center rounded-full border border-[var(--border-subtle)]/90 bg-white/70 px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] shadow-sm backdrop-blur-md">
          {/* Industries Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggle("industries")}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition-colors hover:bg-white/90 hover:text-[var(--ink-primary)]"
            >
              Industries <ChevronDown className="h-3 w-3" />
            </button>
            {openMenu === "industries" && (
              <div className="absolute left-1/2 top-full mt-2 w-60 -translate-x-1/2 rounded-2xl border border-[var(--border-subtle)] bg-white/95 p-1.5 shadow-xl backdrop-blur-md">
                <Link
                  href="/overview"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3 py-2 hover:bg-[var(--accent-soft)]"
                >
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">
                    Indian Pharmaceuticals
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    CMIE sector · FY2017–FY2026
                  </div>
                </Link>
                <div className="mt-1 border-t border-[var(--border-subtle)] px-3 py-1.5 text-[10px] text-[var(--ink-muted)]">
                  Only Pharma is available right now.
                </div>
              </div>
            )}
          </div>

          {/* How? Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggle("how")}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition-colors hover:bg-white/90 hover:text-[var(--ink-primary)]"
            >
              How? <ChevronDown className="h-3 w-3" />
            </button>
            {openMenu === "how" && (
              <div className="absolute left-1/2 top-full mt-2 w-60 -translate-x-1/2 rounded-2xl border border-[var(--border-subtle)] bg-white/95 p-1.5 shadow-xl backdrop-blur-md">
                <Link
                  href="/methods"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3 py-2 hover:bg-[var(--accent-soft)]"
                >
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">Methods</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    Signals, τ bands &amp; safety gates
                  </div>
                </Link>
                <Link
                  href="/benchmarks"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3 py-2 hover:bg-[var(--accent-soft)]"
                >
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">Benchmarks</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    Live reference values &amp; formulas
                  </div>
                </Link>
                <Link
                  href="/coverage"
                  onClick={() => setOpenMenu(null)}
                  className="block rounded-xl px-3 py-2 hover:bg-[var(--accent-soft)]"
                >
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">Data Coverage</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    T0–T3 layers &amp; FY2026 lock
                  </div>
                </Link>
              </div>
            )}
          </div>

          {/* About Link */}
          <Link
            href="/#about"
            onClick={() => setOpenMenu(null)}
            className="rounded-full px-3 py-1.5 transition-colors hover:bg-white/90 hover:text-[var(--ink-primary)]"
          >
            About
          </Link>
        </nav>

        {/* Rightmost Profile Icon Dropdown (ONLY place for Privacy & Account) */}
        <div className="pointer-events-auto relative justify-self-end">
          <button
            type="button"
            onClick={() => toggle("profile")}
            aria-label="Profile and privacy menu"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white/80 text-[var(--ink-primary)] shadow-sm backdrop-blur-md transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            <User className="h-4 w-4" />
          </button>

          {openMenu === "profile" && (
            <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl border border-[var(--border-subtle)] bg-white/95 p-1.5 shadow-xl backdrop-blur-md">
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
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <User className="h-3.5 w-3.5" /> Profile &amp; Account
                </Link>
                <Link
                  href="/account#privacy"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Privacy &amp; Data
                </Link>
                <Link
                  href="/account#settings"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <Settings className="h-3.5 w-3.5" /> Settings
                </Link>
              </div>
              <div className="border-t border-[var(--border-subtle)] pt-1 text-xs">
                {loggedIn ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--signal-red)] hover:bg-[var(--signal-red-bg)]"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Log out
                  </button>
                ) : (
                  <Link
                    href="/account"
                    onClick={() => setOpenMenu(null)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                  >
                    <LogIn className="h-3.5 w-3.5" /> Sign in
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Body: Left OptionWheel (desktop) + Horizontal strip (mobile) + Main Content */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col md:flex-row md:gap-4 lg:gap-6 md:px-4 lg:px-6">
        {/* Desktop Option Wheel */}
        <aside className="hidden shrink-0 flex-col justify-between md:sticky md:top-16 md:flex md:h-[calc(100vh-4rem)] md:w-56 lg:w-64">
          <div className="flex-1">
            <OptionWheel
              items={WHEEL_ROUTES.map((r) => r.label)}
              activeIndex={activeWheelIdx}
              fontSize={1.16}
              spacing={2.9}
              curve={0.48}
              tilt={4.5}
              blur={0.38}
              fade={0.16}
              minOpacity={0.32}
              inset={42}
              textColor="#64748b"
              activeColor="#1d4ed8"
              onSelect={(idx) => {
                const target = WHEEL_ROUTES[idx];
                if (target && target.href !== pathname) {
                  router.push(target.href);
                }
              }}
            />
          </div>
          <div className="pb-5 pl-[42px] pr-3 text-[10px] leading-relaxed text-[var(--ink-muted)]">
            Scroll or click wheel to navigate · Signals only, not credit advice.
          </div>
        </aside>

        {/* Mobile compact pill bar */}
        <nav className="flex gap-1.5 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 md:hidden">
          {WHEEL_ROUTES.map(({ href, label }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <main className="min-w-0 flex-1 px-4 py-4 sm:px-6 md:pl-2 md:pr-2 lg:pr-4">
          <div className="w-full max-w-[1140px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
