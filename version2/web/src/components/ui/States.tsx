import { AlertCircle } from "lucide-react";
import { API_BASE_URL } from "@/lib/api";

export function ApiErrorState({ message }: { message: string }) {
  return (
    <div className="card-surface border-amber-200 bg-[var(--signal-yellow-bg)] p-6 text-sm text-[var(--ink-primary)]">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--signal-yellow)]" />
        <div>
          <h2 className="font-semibold">Cannot reach the V2 FastAPI backend</h2>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">{message}</p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-white/80 p-3 font-mono text-[11px] text-[var(--ink-primary)]">
            python -m uvicorn version2.api.main:app --reload --port 8000
          </pre>
          <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
            Expected API URL: <code>{API_BASE_URL}</code>
          </p>
        </div>
      </div>
    </div>
  );
}

export function LoadingSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-8 w-64 rounded-lg bg-[var(--bg-subtle)]" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-[var(--bg-subtle)]" />
        ))}
      </div>
      <div className="h-72 rounded-xl bg-[var(--bg-subtle)]" />
    </div>
  );
}
