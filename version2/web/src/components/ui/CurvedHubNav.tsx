"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface HubNavRoute {
  href: string;
  label: string;
}

interface CurvedHubNavProps {
  routes: HubNavRoute[];
  activeHref: string | null;
  onNavigate: (href: string) => void;
}

const VB_W = 286;
const VB_H = 540;
const HUB = { x: 24, y: VB_H / 2 };

// Arc geometry for placing routes from top (Overview) to bottom (Rating)
const ARC_RX = 132;
const ARC_RY = 216;
const START_DEG = -66;
const END_DEG = 66;

// Outer decorative curved corner boundary
const BOUNDARY_PATH = `M 0 18 Q 198 30 202 ${VB_H / 2} Q 198 ${VB_H - 30} 0 ${VB_H - 18}`;
const INNER_ORBIT_PATH = `M 24 ${VB_H / 2 - 228} A 144 228 0 0 1 24 ${VB_H / 2 + 228}`;

function buildCurvyPath(x1: number, y1: number, x2: number, y2: number, idx: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  // Subtle organic wave: alternates gentle curve direction per route
  const bendSign = idx % 2 === 0 ? 1 : -1;
  const amp1 = Math.min(26, Math.max(12, len * 0.14)) * bendSign;
  const amp2 = Math.min(18, Math.max(8, len * 0.09)) * -bendSign;

  const c1x = x1 + dx * 0.36 + nx * amp1;
  const c1y = y1 + dy * 0.36 + ny * amp1;
  const c2x = x1 + dx * 0.72 + nx * amp2;
  const c2y = y1 + dy * 0.72 + ny * amp2;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

/**
 * Curved left-corner hub navigation inspired by the notebook sketch:
 * - No visible connecting line on the Landing Page (activeHref === null).
 * - When a route is clicked/active, a smooth curvy Bézier line shoots out from the hub dot.
 * - Hovering previews a subtle dashed trajectory without changing route state.
 */
export function CurvedHubNav({ routes, activeHref, onNavigate }: CurvedHubNavProps) {
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);

  const nodes = useMemo(() => {
    const count = Math.max(routes.length - 1, 1);
    return routes.map((r, i) => {
      const deg = START_DEG + ((END_DEG - START_DEG) * i) / count;
      const rad = (deg * Math.PI) / 180;
      const x = Number((HUB.x + ARC_RX * Math.cos(rad)).toFixed(1));
      const y = Number((HUB.y + ARC_RY * Math.sin(rad)).toFixed(1));
      return {
        ...r,
        index: i,
        x,
        y,
        path: buildCurvyPath(HUB.x, HUB.y, x, y, i),
      };
    });
  }, [routes]);

  const activeNode = nodes.find((n) => n.href === activeHref) ?? null;
  const hoverNode =
    hoveredHref && hoveredHref !== activeHref
      ? nodes.find((n) => n.href === hoveredHref) ?? null
      : null;

  return (
    <div
      className="relative select-none"
      style={{ width: `${VB_W}px`, height: `${VB_H}px` }}
      aria-label="Section hub navigation"
    >
      <svg
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="hubShellGrad" cx="0%" cy="50%" r="100%">
            <stop offset="0%" stopColor="#eff4ff" stopOpacity="0.88" />
            <stop offset="68%" stopColor="#ffffff" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#f8f9fb" stopOpacity="0.52" />
          </radialGradient>
          <filter id="hubLineGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Curved corner boundary shell */}
        <path
          d={`${BOUNDARY_PATH} Z`}
          fill="url(#hubShellGrad)"
          stroke="#cbd5e1"
          strokeWidth="1.25"
        />

        {/* Delicate inner orbital track */}
        <path
          d={INNER_ORBIT_PATH}
          fill="none"
          stroke="#dbe4f2"
          strokeWidth="1"
          strokeDasharray="3 5"
        />

        {/* Faint radial constellation ticks near the hub */}
        {nodes.map((n) => {
          const dx = n.x - HUB.x;
          const dy = n.y - HUB.y;
          const len = Math.hypot(dx, dy) || 1;
          return (
            <line
              key={`tick-${n.href}`}
              x1={Number((HUB.x + (dx / len) * 14).toFixed(1))}
              y1={Number((HUB.y + (dy / len) * 14).toFixed(1))}
              x2={Number((HUB.x + (dx / len) * 24).toFixed(1))}
              y2={Number((HUB.y + (dy / len) * 24).toFixed(1))}
              stroke="#c9d2e0"
              strokeWidth="1"
              strokeLinecap="round"
            />
          );
        })}

        {/* Hover preview line (subtle dashed, never replaces active line) */}
        {hoverNode && (
          <path
            key={`hover-${hoverNode.href}`}
            d={hoverNode.path}
            fill="none"
            stroke="#60a5fa"
            strokeWidth="1.5"
            strokeDasharray="4 5"
            strokeLinecap="round"
            className="hub-line-preview"
          />
        )}

        {/* Active shooting curvy line — completely absent on Landing Page */}
        {activeNode && (
          <g key={`active-${activeNode.href}`}>
            <path
              d={activeNode.path}
              fill="none"
              stroke="#1d4ed8"
              strokeWidth="4"
              strokeOpacity="0.16"
              strokeLinecap="round"
              pathLength={1}
              className="hub-line-shoot"
              filter="url(#hubLineGlow)"
            />
            <path
              d={activeNode.path}
              fill="none"
              stroke="#1d4ed8"
              strokeWidth="2.1"
              strokeLinecap="round"
              pathLength={1}
              className="hub-line-shoot"
            />
          </g>
        )}

        {/* Hub ambient pulse ring */}
        <circle
          cx={HUB.x}
          cy={HUB.y}
          r="12"
          fill="none"
          stroke="#1d4ed8"
          strokeOpacity="0.28"
          strokeWidth="1.25"
          className="hub-dot-pulse"
        />

        {/* Endpoint dots on the arc */}
        {nodes.map((n) => {
          const isActive = n.href === activeHref;
          const isHover = n.href === hoveredHref;
          return (
            <g key={`dot-${n.href}`}>
              {isActive && (
                <circle
                  cx={n.x}
                  cy={n.y}
                  r="8"
                  fill="#1d4ed8"
                  fillOpacity="0.16"
                  className="hub-node-pop"
                />
              )}
              <circle
                cx={n.x}
                cy={n.y}
                r={isActive ? 4.8 : isHover ? 4.2 : 3.2}
                fill={isActive ? "#1d4ed8" : isHover ? "#3b82f6" : "#94a3b8"}
                stroke="#ffffff"
                strokeWidth="1.5"
                style={{ transition: "all 180ms ease" }}
              />
            </g>
          );
        })}
      </svg>

      {/* Clickable center hub dot -> returns to Landing Page */}
      <Link
        href="/"
        onClick={(e) => {
          e.preventDefault();
          onNavigate("/");
        }}
        title="Back to Landing Page"
        aria-label="Back to Landing Page"
        style={{
          left: `${HUB.x}px`,
          top: `${HUB.y}px`,
        }}
        className="group absolute z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
      >
        <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-[var(--accent)] shadow-sm transition-transform group-hover:scale-125" />
      </Link>

      {/* Crisp HTML labels anchored directly beside each arc node */}
      {nodes.map((n) => {
        const isActive = n.href === activeHref;
        const isHover = n.href === hoveredHref;
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={isActive ? "page" : undefined}
            onMouseEnter={() => setHoveredHref(n.href)}
            onMouseLeave={() => setHoveredHref((cur) => (cur === n.href ? null : cur))}
            onFocus={() => setHoveredHref(n.href)}
            onBlur={() => setHoveredHref((cur) => (cur === n.href ? null : cur))}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(n.href);
            }}
            style={{
              left: `${(n.x + 11).toFixed(1)}px`,
              top: `${n.y.toFixed(1)}px`,
            }}
            className={`absolute z-10 -translate-y-1/2 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] tracking-[-0.01em] transition-all duration-150 ${
              isActive
                ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)] shadow-sm ring-1 ring-[var(--accent)]/20"
                : isHover
                  ? "bg-white/90 font-medium text-[var(--ink-primary)] shadow-sm"
                  : "font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {n.label}
          </Link>
        );
      })}
    </div>
  );
}
