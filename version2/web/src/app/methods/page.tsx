"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { ApiErrorState, LoadingSkeleton } from "@/components/ui/States";
import { api } from "@/lib/api";
import type { MethodologySpecResponse } from "@/lib/types";

export default function MethodsPage() {
  const [data, setData] = useState<MethodologySpecResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getMethodologySpec("0.2.0").then(setData).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ApiErrorState message={error} />;
  if (!data) return <LoadingSkeleton />;

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Ratings &amp; Methods</h1>
          <SignalBadge label={`spec v${data.version}`} tone="accent" />
          <SignalBadge label={`${data.metric_count} canonical metrics`} tone="green" />
        </div>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Versioned YAML specification loaded directly by the engine with deterministic SHA-256 hashing.
        </p>
      </header>

      <Card title="Specification Fingerprints">
        <dl className="grid gap-4 font-mono text-[11px] sm:grid-cols-2">
          <div className="rounded-lg bg-[var(--bg-canvas)] p-3">
            <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              rating_spec_{data.version}.yaml SHA-256
            </dt>
            <dd className="mt-1 break-all">{data.spec_hash}</dd>
          </div>
          <div className="rounded-lg bg-[var(--bg-canvas)] p-3">
            <dt className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              metric_registry.yaml SHA-256
            </dt>
            <dd className="mt-1 break-all">{data.metric_registry_hash}</dd>
          </div>
        </dl>
      </Card>

      <Card title="Active Rating Spec (Live JSON)" subtitle="Changing any value bumps spec_version and spec_hash.">
        <pre className="max-h-[460px] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 font-mono text-[11px] leading-relaxed text-[var(--ink-primary)]">
          {JSON.stringify(data.spec, null, 2)}
        </pre>
      </Card>
    </div>
  );
}
