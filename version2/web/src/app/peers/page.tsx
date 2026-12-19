"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { PeersPreviewResponse } from "@/lib/types";

export default function PeersPage() {
  const [data, setData] = useState<PeersPreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getPeersPreview().then(setData).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ApiErrorState message={error} />;
  if (!data) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Peer Explorer</h1>
          <SignalBadge label={data.l2_enabled ? "L2 Live" : "L2 Flagged → L0/L1"} tone="yellow" />
          <SignalBadge
            label={data.l3_enabled ? "L3 Enabled" : "L3 Dormant (default off)"}
            tone={data.l3_enabled ? "accent" : "neutral"}
          />
        </div>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">{data.l2_note}</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.groups.map((g) => (
          <Card key={g.segment} title={g.label} subtitle={g.segment}>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">{g.description}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <SignalBadge label={`Fit weight: ${g.segment_match_weight.toFixed(2)}`} tone="accent" />
              <SignalBadge label={`Peers: ${g.peer_count}`} />
            </div>
          </Card>
        ))}
      </div>

      <Card
        title="L2 Peer Rules & L3 Anonymity Protection"
        subtitle="Configured centrally in version2/specs/peer_groups.yaml"
      >
        <div className="grid gap-4 text-xs sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div className="font-semibold text-[var(--ink-primary)]">Curated Peer Pool (L2)</div>
            <ul className="mt-2 space-y-1 text-[var(--ink-secondary)]">
              <li>• Full peer rating: ≥ {data.min_peers_full_rating} peers</li>
              <li>• Peer band with warning: {data.min_peers_band_with_warning}–{data.min_peers_full_rating - 1} peers</li>
              <li>• Fallback to L0/L1: &lt; {data.min_peers_band_with_warning} peers</li>
              <li>• Winsorization (peer rows only): {data.winsorize_quantiles.map((q) => `${q * 100}%`).join(" / ")}</li>
            </ul>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div className="font-semibold text-[var(--ink-primary)]">Community Pool (L3)</div>
            <p className="mt-2 leading-relaxed text-[var(--ink-secondary)]">{data.l3_note}</p>
            <div className="mt-2 font-mono text-[11px] text-[var(--ink-muted)]">
              k_min = {data.l3_k_min} · spec_hash = {data.peer_groups_hash.slice(0, 16)}…
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
