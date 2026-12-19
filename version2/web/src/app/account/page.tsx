"use client";

import { Download, KeyRound, LogOut, ShieldCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { api } from "@/lib/api";
import type {
  AccountInventoryResponse,
  DeletionReceipt,
  SavedWorkspaceSummary,
} from "@/lib/types";

const TOKEN_STORAGE_KEY = "v2_dev_jwt";

export default function AccountPage() {
  const router = useRouter();
  const [alias, setAlias] = useState("analyst_demo");
  const [token, setToken] = useState<string | null>(null);
  const [inventory, setInventory] = useState<AccountInventoryResponse | null>(null);
  const [workspaces, setWorkspaces] = useState<SavedWorkspaceSummary[]>([]);
  const [receipt, setReceipt] = useState<DeletionReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshAccount = useCallback(async (jwt: string) => {
    const [inv, ws] = await Promise.all([api.getAccountInventory(jwt), api.listWorkspaces(jwt)]);
    setInventory(inv);
    setWorkspaces(ws.workspaces);
  }, []);

  useEffect(() => {
    const stored = typeof window !== "undefined" ? window.localStorage.getItem(TOKEN_STORAGE_KEY) : null;
    if (!stored) return;
    setToken(stored);
    refreshAccount(stored).catch(() => {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      setToken(null);
    });
  }, [refreshAccount]);

  async function signIn() {
    setBusy(true);
    setError(null);
    setReceipt(null);
    try {
      const res = await api.getDevToken(alias);
      window.localStorage.setItem(TOKEN_STORAGE_KEY, res.access_token);
      setToken(res.access_token);
      await refreshAccount(res.access_token);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setInventory(null);
    setWorkspaces([]);
  }

  async function togglePoolConsent(granted: boolean) {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await api.recordConsent(token, "pool_contribution", granted);
      await refreshAccount(token);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function loadWorkspace(wid: string) {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.loadWorkspace(token, wid);
      router.push(`/rate?session_id=${encodeURIComponent(res.session_id)}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeWorkspace(wid: string) {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteWorkspace(token, wid);
      await refreshAccount(token);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleExport() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const bundle = await api.exportAccount(token);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "account_export.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleHardDelete() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const del = await api.deleteAccount(token);
      setReceipt(del);
      signOut();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Privacy &amp; Account</h1>
            <SignalBadge label="RLS + Per-User DEK" tone="green" />
          </div>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Manage saved encrypted workspaces, consent choices, JSON exports, and cryptographic hard delete.
          </p>
        </div>
        {token && (
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-red-200 bg-[var(--signal-red-bg)] px-4 py-3 text-xs text-[var(--signal-red)]">
          {error}
        </div>
      )}

      {receipt && (
        <Card title="Cryptographic Erasure Receipt" subtitle="All tenant rows and DEK key material were destroyed.">
          <dl className="space-y-1.5 font-mono text-[11px] text-[var(--signal-green)]">
            <div>receipt_id: {receipt.receipt_id}</div>
            <div className="break-all">tenant_hash: {receipt.tenant_hash}</div>
            <div className="break-all">receipt_hash: {receipt.receipt_hash}</div>
            <div>
              deleted_workspaces: {receipt.deleted_workspaces} · deleted_consents:{" "}
              {receipt.deleted_consents} · dek_destroyed: {String(receipt.dek_destroyed)}
            </div>
          </dl>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Ephemeral (Default)" subtitle="Recommended for quick checks">
          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            Uploaded statements stay strictly in RAM for up to 60 minutes. Zero database or disk writes.
          </p>
        </Card>
        <Card title="Saved Workspace" subtitle="Requires sign-in + PostgreSQL 16">
          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            Encrypted with a per-user DEK under Row-Level Security (`FORCE RLS`). Hard delete destroys the key.
          </p>
        </Card>
        <Card title="Local Offline Mode" subtitle="Zero network egress">
          <code className="block rounded bg-[var(--bg-canvas)] p-2 font-mono text-[10px]">
            docker compose -f version2/docker-compose.yml --profile local run --rm engine-local
          </code>
        </Card>
      </div>

      {!token ? (
        <Card
          title="Sign in (Local Dev JWT)"
          subtitle="Uses the pluggable OIDCVerifier adapter (swap to Auth0/Clerk/Supabase in production)."
        >
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              placeholder="account alias"
              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void signIn()}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" /> Sign in locally
            </button>
          </div>
          <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
            Requires Docker PostgreSQL running on <code>127.0.0.1:5433</code> for saved workspace storage.
          </p>
        </Card>
      ) : (
        <>
          {inventory && (
            <Card title="Data Inventory & Consent" subtitle={`Signed in as tenant ${inventory.tenant_id}`}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap gap-2">
                  <SignalBadge label={`${inventory.saved_workspace_count} saved workspace(s)`} tone="accent" />
                  <SignalBadge label={`KMS: ${inventory.kms_key_id}`} />
                  <SignalBadge
                    label={`L3 Pool opt-in: ${inventory.pool_opt_in ? "ON" : "OFF (default)"}`}
                    tone={inventory.pool_opt_in ? "yellow" : "green"}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void togglePoolConsent(!inventory.pool_opt_in)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {inventory.pool_opt_in ? "Revoke L3 opt-in" : "Record L3 opt-in (dormant)"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleExport()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
                  >
                    <Download className="h-3.5 w-3.5" /> Export JSON
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleHardDelete()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-[var(--signal-red)] hover:bg-[var(--signal-red-bg)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Hard delete account
                  </button>
                </div>
              </div>
            </Card>
          )}

          <Card title="Saved Encrypted Workspaces" subtitle="Click Open in Rating to decrypt into a transient session.">
            {workspaces.length === 0 ? (
              <p className="py-4 text-xs text-[var(--ink-muted)]">
                No saved workspaces yet. Rate a company in <strong>Company Rating</strong> and click{" "}
                <strong>Save to Workspace</strong>.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                {workspaces.map((ws) => (
                  <li key={ws.workspace_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <div className="font-semibold text-[var(--ink-primary)]">{ws.label}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {ws.basis} · {ws.statement_status} ·{" "}
                        {ws.years.length ? `FY${ws.years[0]}–FY${ws.years[ws.years.length - 1]}` : "empty"}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void loadWorkspace(ws.workspace_id)}
                        className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                      >
                        Open in Rating
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeWorkspace(ws.workspace_id)}
                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-[var(--signal-red)] hover:bg-[var(--signal-red-bg)]"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
