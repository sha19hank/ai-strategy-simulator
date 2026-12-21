"use client";

import {
  AlertTriangle,
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Pencil,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { SignalBadge } from "@/components/ui/SignalBadge";
import { api } from "@/lib/api";
import type {
  AccountInventoryResponse,
  DeletionReceipt,
  InspectUploadResponse,
  SavedWorkspaceSummary,
  ValidateUploadResponse,
} from "@/lib/types";

const TOKEN_STORAGE_KEY = "v2_dev_jwt";
const PROFILE_META_KEY = "v2_profile_meta";
const USER_PREFS_KEY = "v2_user_prefs";

interface ProfileMeta {
  username: string;
  email: string;
  joinedAt: string;
  company?: string;
  role?: string;
  location?: string;
  bio?: string;
  avatarDataUrl?: string | null;
  bannerDataUrl?: string | null;
}

const MAX_AVATAR_BYTES = 1_500_000;
const MAX_BANNER_BYTES = 2_000_000;
const ALLOWED_AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

interface UserPrefs {
  unit: string;
  basis: string;
  segment: string;
}

const DEFAULT_PREFS: UserPrefs = {
  unit: "inr_million",
  basis: "standalone",
  segment: "",
};

const USERNAME_RE = /^[a-zA-Z0-9_-]{3,32}$/;

const SEGMENTS = [
  { value: "", label: "Undeclared" },
  { value: "formulations_domestic", label: "Domestic Formulations" },
  { value: "formulations_export", label: "Export Formulations" },
  { value: "api", label: "API / Bulk Drugs" },
  { value: "cdmo_cro", label: "CDMO / CRO" },
  { value: "biologics", label: "Biologics & Biosimilars" },
  { value: "mixed", label: "Diversified / Mixed" },
];

export default function AccountPage() {
  const router = useRouter();

  // Auth / profile state
  const [authTab, setAuthTab] = useState<"login" | "signup">("login");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [suUsername, setSuUsername] = useState("");
  const [suEmail, setSuEmail] = useState("");
  const [suPassword, setSuPassword] = useState("");
  const [suConfirm, setSuConfirm] = useState("");

  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileMeta | null>(null);
  const [inventory, setInventory] = useState<AccountInventoryResponse | null>(null);
  const [workspaces, setWorkspaces] = useState<SavedWorkspaceSummary[]>([]);
  const [dbOffline, setDbOffline] = useState(false);
  const [receipt, setReceipt] = useState<DeletionReceipt | null>(null);

  // Settings / Edit Profile state
  const [editUsername, setEditUsername] = useState("");
  const [editCompany, setEditCompany] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editBio, setEditBio] = useState("");
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [settingsNote, setSettingsNote] = useState<string | null>(null);

  // Privacy / peer-review contribution state (strictly OFF by default, separate from personal saves)
  const [localPeerOptIn, setLocalPeerOptIn] = useState(false);
  const [peerInspect, setPeerInspect] = useState<InspectUploadResponse | null>(null);
  const [peerValidation, setPeerValidation] = useState<ValidateUploadResponse | null>(null);
  const [peerSubmitted, setPeerSubmitted] = useState(false);
  const [peerUnit, setPeerUnit] = useState("inr_million");
  const [peerBusy, setPeerBusy] = useState(false);
  const [peerError, setPeerError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshAccount = useCallback(async (jwt: string) => {
    try {
      const [inv, ws] = await Promise.all([api.getAccountInventory(jwt), api.listWorkspaces(jwt)]);
      setInventory(inv);
      setWorkspaces(ws.workspaces);
      setDbOffline(false);
    } catch {
      // Backend works in Ephemeral mode even when Docker PostgreSQL (127.0.0.1:5433) is stopped
      setInventory(null);
      setWorkspaces([]);
      setDbOffline(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const rawPrefs = window.localStorage.getItem(USER_PREFS_KEY);
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs) as Partial<UserPrefs>;
        const next = {
          unit: parsed.unit ?? DEFAULT_PREFS.unit,
          basis: parsed.basis ?? DEFAULT_PREFS.basis,
          segment: parsed.segment ?? DEFAULT_PREFS.segment,
        };
        setPrefs(next);
        setPeerUnit(next.unit);
      }
      const rawProfile = window.localStorage.getItem(PROFILE_META_KEY);
      if (rawProfile) {
        const pm = JSON.parse(rawProfile) as ProfileMeta;
        setProfile(pm);
        setEditUsername(pm.username ?? "");
        setEditCompany(pm.company ?? "");
        setEditRole(pm.role ?? "");
        setEditLocation(pm.location ?? "");
        setEditBio(pm.bio ?? "");
      }
    } catch {
      // ignore malformed local prefs
    }
    const stored = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!stored) return;
    setToken(stored);
    void refreshAccount(stored);
  }, [refreshAccount]);

  // Honor hash anchors smoothly after initial client render
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash) {
      const id = window.location.hash.slice(1);
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  async function completeLocalAuth(meta: ProfileMeta) {
    // Issues a signed HS256 dev JWT via OIDC_MODE=local (passwords are never stored in localStorage)
    const res = await api.getDevToken(meta.username);
    const nextMeta: ProfileMeta = {
      ...meta,
      company: profile?.company ?? "",
      role: profile?.role ?? "",
      location: profile?.location ?? "",
      bio: profile?.bio ?? "",
      avatarDataUrl: profile?.avatarDataUrl ?? null,
      bannerDataUrl: profile?.bannerDataUrl ?? null,
    };
    window.localStorage.setItem(TOKEN_STORAGE_KEY, res.access_token);
    window.localStorage.setItem(PROFILE_META_KEY, JSON.stringify(nextMeta));
    window.dispatchEvent(new Event("v2-profile-updated"));
    setToken(res.access_token);
    setProfile(nextMeta);
    setEditUsername(nextMeta.username);
    setEditCompany(nextMeta.company ?? "");
    setEditRole(nextMeta.role ?? "");
    setEditLocation(nextMeta.location ?? "");
    setEditBio(nextMeta.bio ?? "");
    setReceipt(null);
    await refreshAccount(res.access_token);
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const idClean = loginIdentifier.trim();
    if (idClean.length < 2) {
      setError("Enter your username or email address.");
      return;
    }
    if (loginPassword.length < 6) {
      setError("Enter your password (at least 6 characters).");
      return;
    }
    const rawAlias = idClean.includes("@") ? idClean.split("@")[0] : idClean;
    const slug = rawAlias.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 32);
    if (!USERNAME_RE.test(slug)) {
      setError("Username must be 3–32 characters (letters, numbers, _ or -).");
      return;
    }
    setBusy(true);
    try {
      const meta: ProfileMeta = {
        username: slug.toLowerCase(),
        email: idClean.includes("@") ? idClean.toLowerCase() : `${slug.toLowerCase()}@local.dev`,
        joinedAt: profile?.joinedAt ?? new Date().toISOString().slice(0, 10),
      };
      await completeLocalAuth(meta);
      setLoginPassword("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSignup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const uname = suUsername.trim().toLowerCase();
    const emailClean = suEmail.trim().toLowerCase();
    if (!USERNAME_RE.test(uname)) {
      setError("Username must be 3–32 characters (letters, numbers, _ or -).");
      return;
    }
    if (!emailClean || !emailClean.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (suPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (suPassword !== suConfirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await completeLocalAuth({
        username: uname,
        email: emailClean,
        joinedAt: new Date().toISOString().slice(0, 10),
      });
      setSuPassword("");
      setSuConfirm("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.dispatchEvent(new Event("v2-profile-updated"));
    setToken(null);
    setInventory(null);
    setWorkspaces([]);
    setDbOffline(false);
    setSettingsNote(null);
  }

  function persistProfile(nextMeta: ProfileMeta, note: string) {
    try {
      window.localStorage.setItem(PROFILE_META_KEY, JSON.stringify(nextMeta));
    } catch {
      setSettingsNote("Browser storage is full — try a smaller image file.");
      return;
    }
    window.dispatchEvent(new Event("v2-profile-updated"));
    setProfile(nextMeta);
    setSettingsNote(note);
  }

  function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const nextName = editUsername.trim().toLowerCase();
    if (!USERNAME_RE.test(nextName)) {
      setSettingsNote("Username must be 3–32 characters (letters, numbers, _ or -).");
      return;
    }
    const nextMeta: ProfileMeta = {
      username: nextName,
      email: profile?.email ?? `${nextName}@local.dev`,
      joinedAt: profile?.joinedAt ?? new Date().toISOString().slice(0, 10),
      company: editCompany.trim().slice(0, 80),
      role: editRole.trim().slice(0, 60),
      location: editLocation.trim().slice(0, 60),
      bio: editBio.trim().slice(0, 240),
      avatarDataUrl: profile?.avatarDataUrl ?? null,
      bannerDataUrl: profile?.bannerDataUrl ?? null,
    };
    persistProfile(nextMeta, `Profile updated for @${nextName}.`);
  }

  function handleBannerSelect(file: File | null) {
    if (!file) return;
    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      setSettingsNote("Please pick a PNG, JPG, or WEBP image for your banner.");
      return;
    }
    if (file.size > MAX_BANNER_BYTES) {
      setSettingsNote("Banner image must be under 2 MB so it fits cleanly on your device.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const base: ProfileMeta = profile ?? {
        username: editUsername.trim().toLowerCase() || "local_user",
        email: "local@dev",
        joinedAt: new Date().toISOString().slice(0, 10),
      };
      persistProfile(
        { ...base, bannerDataUrl: reader.result },
        "Banner image updated (stored privately on your device)."
      );
    };
    reader.readAsDataURL(file);
  }

  function handleRemoveBanner() {
    if (!profile) return;
    persistProfile({ ...profile, bannerDataUrl: null }, "Reset to default blue banner.");
  }

  function handleAvatarSelect(file: File | null) {
    if (!file) return;
    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      setSettingsNote("Please pick a PNG, JPG, or WEBP image for your profile picture.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setSettingsNote("Profile picture must be under 1.5 MB so it fits cleanly on your device.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const base: ProfileMeta = profile ?? {
        username: editUsername.trim().toLowerCase() || "local_user",
        email: "local@dev",
        joinedAt: new Date().toISOString().slice(0, 10),
      };
      persistProfile(
        { ...base, avatarDataUrl: reader.result },
        "Profile photo updated (stored privately on your device)."
      );
    };
    reader.readAsDataURL(file);
  }

  function handleRemoveAvatar() {
    if (!profile) return;
    persistProfile({ ...profile, avatarDataUrl: null }, "Profile photo removed.");
  }

  function savePreferences(next: UserPrefs) {
    setPrefs(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(USER_PREFS_KEY, JSON.stringify(next));
    }
    setSettingsNote("Default preferences saved locally on this device.");
  }

  async function togglePoolConsent(granted: boolean) {
    setLocalPeerOptIn(granted);
    if (!token || dbOffline) return;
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

  async function handlePeerFile(file: File | null) {
    if (!file) return;
    setPeerBusy(true);
    setPeerError(null);
    setPeerValidation(null);
    setPeerSubmitted(false);
    try {
      const insp = await api.inspectFile(file);
      setPeerInspect(insp);
      if (insp.suggested_unit) setPeerUnit(insp.suggested_unit);

      const columnMap: Record<string, string> = {};
      for (const m of insp.mappings) {
        if (m.canonical_field) columnMap[m.raw_header] = m.canonical_field;
      }
      const hasFy = Object.values(columnMap).includes("fy");
      const missingT0 = ["sales", "pat", "total_assets", "net_worth"].filter(
        (f) => !Object.values(columnMap).includes(f)
      );
      if (!hasFy || missingT0.length > 0) {
        setPeerError(
          `Rejected before submission — missing required column(s): ${!hasFy ? "fy, " : ""}${missingT0.join(", ")}. Please upload a valid T0–T3 CSV/XLSX.`
        );
        return;
      }

      // Reuse the exact hardened validation pipeline (blocks gibberish, scale jumps, bad numbers)
      const val = await api.validateData({
        rows: insp.rows,
        column_map: columnMap,
        unit: insp.suggested_unit ?? peerUnit,
        basis: prefs.basis,
        statement_status: "audited",
        segment: prefs.segment || null,
        company_name: null,
      });
      setPeerValidation(val);
      // Immediately wipe the temporary RAM session so peer-review staging never lingers
      if (val.session_id) {
        void api.deleteSession(val.session_id).catch(() => {});
      }
    } catch (e) {
      setPeerError((e as Error).message);
    } finally {
      setPeerBusy(false);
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
      window.localStorage.removeItem(PROFILE_META_KEY);
      setProfile(null);
      signOut();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const effectiveOptIn = inventory ? inventory.pool_opt_in : localPeerOptIn;
  const initials = (profile?.username ?? "G").slice(0, 2).toUpperCase();

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Profile &amp; Account</h1>
            <SignalBadge label="Ephemeral by default" tone="green" />
          </div>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Manage your account details, saved company ratings, privacy controls, optional peer-review contributions, and preferences.
          </p>
        </div>
        {token && (
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
          >
            <LogOut className="h-3.5 w-3.5" /> Log out
          </button>
        )}
      </header>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-[var(--signal-red-bg)] px-4 py-3 text-xs text-[var(--signal-red)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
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

      {/* 1. PROFILE HERO SECTION (artistic signature-blue banner when signed in) */}
      <section id="profile" className="scroll-mt-24">
        {!token ? (
          <Card
            title="1. Profile"
            subtitle="Sign in or create a local profile to save company ratings. You can still use the whole site anonymously in Ephemeral mode."
          >
            <div className="space-y-4">
              <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("login");
                    setError(null);
                  }}
                  className={`rounded-full px-4 py-1.5 transition-colors ${
                    authTab === "login"
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("signup");
                    setError(null);
                  }}
                  className={`rounded-full px-4 py-1.5 transition-colors ${
                    authTab === "signup"
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Sign up
                </button>
              </div>

              {authTab === "login" ? (
                <form onSubmit={handleLogin} className="grid max-w-lg gap-3 text-xs">
                  <label>
                    <span className="mb-1 block font-semibold text-[var(--ink-primary)]">
                      Username or email
                    </span>
                    <input
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="analyst_demo or you@company.com"
                      required
                      className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                    />
                  </label>
                  <label>
                    <span className="mb-1 block font-semibold text-[var(--ink-primary)]">
                      Password
                    </span>
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                    />
                  </label>
                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Log in
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSignup} className="grid max-w-lg gap-3 text-xs sm:grid-cols-2">
                  <label>
                    <span className="mb-1 block font-semibold text-[var(--ink-primary)]">
                      Unique username
                    </span>
                    <input
                      value={suUsername}
                      onChange={(e) => setSuUsername(e.target.value)}
                      placeholder="e.g. priya_pharma"
                      required
                      className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                    />
                  </label>
                  <label>
                    <span className="mb-1 block font-semibold text-[var(--ink-primary)]">
                      Email
                    </span>
                    <input
                      type="email"
                      value={suEmail}
                      onChange={(e) => setSuEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                    />
                  </label>
                  <label>
                    <span className="mb-1 block font-semibold text-[var(--ink-primary)]">
                      Password
                    </span>
                    <input
                      type="password"
                      value={suPassword}
                      onChange={(e) => setSuPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      required
                      className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                    />
                  </label>
                  <label>
                    <span className="mb-1 block font-semibold text-[var(--ink-primary)]">
                      Confirm password
                    </span>
                    <input
                      type="password"
                      value={suConfirm}
                      onChange={(e) => setSuConfirm(e.target.value)}
                      placeholder="Repeat password"
                      required
                      className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                    />
                  </label>
                  <div className="pt-1 sm:col-span-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
                    >
                      <User className="h-3.5 w-3.5" /> Create local account
                    </button>
                  </div>
                </form>
              )}

              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                <strong>Local dev auth notice:</strong> Passwords are never saved to browser storage.
                In local mode (<code>OIDC_MODE=local</code>), signing in mints a short-lived local JWT bound to
                your username; production password auth &amp; unique-username enforcement connect to
                Auth0 / Clerk / Supabase or a PostgreSQL <code>users</code> table before launch.
              </p>
            </div>
          </Card>
        ) : (
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-blue-200/80 bg-white shadow-sm">
            {/* Signature-blue default banner (or user-uploaded custom banner) */}
            <div
              className="group/banner relative h-28 overflow-hidden sm:h-36"
              style={
                profile?.bannerDataUrl
                  ? undefined
                  : {
                      background:
                        "linear-gradient(125deg, #1d4ed8 0%, #1e40af 52%, #172554 100%)",
                    }
              }
            >
              {profile?.bannerDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.bannerDataUrl}
                  alt="Profile banner"
                  className="h-full w-full object-cover"
                />
              ) : (
                <svg
                  viewBox="0 0 900 160"
                  preserveAspectRatio="xMidYMid slice"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  <defs>
                    <radialGradient id="profGlow" cx="78%" cy="30%" r="48%">
                      <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.42" />
                      <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <rect width="900" height="160" fill="url(#profGlow)" />
                  {/* Flowing curved orbital arcs echoing CurvedHubNav */}
                  <path
                    d="M -20 132 Q 220 22 470 116 T 940 34"
                    fill="none"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M -40 156 Q 260 66 540 138 T 940 82"
                    fill="none"
                    stroke="rgba(191,219,254,0.18)"
                    strokeWidth="1"
                    strokeDasharray="4 6"
                  />
                  <circle cx="760" cy="48" r="78" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />
                  <circle cx="760" cy="48" r="118" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                  {/* Subtle constellation dots */}
                  <line x1="650" y1="36" x2="718" y2="74" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
                  <line x1="718" y1="74" x2="806" y2="42" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
                  <line x1="806" y1="42" x2="852" y2="96" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
                  <circle cx="650" cy="36" r="2.8" fill="rgba(255,255,255,0.55)" />
                  <circle cx="718" cy="74" r="3.2" fill="rgba(191,219,254,0.85)" />
                  <circle cx="806" cy="42" r="2.6" fill="rgba(255,255,255,0.72)" />
                  <circle cx="852" cy="96" r="2.2" fill="rgba(255,255,255,0.45)" />
                  <circle cx="290" cy="64" r="2.4" fill="rgba(255,255,255,0.38)" />
                  <circle cx="430" cy="92" r="2" fill="rgba(191,219,254,0.42)" />
                </svg>
              )}

              <div className="absolute right-3.5 top-3 flex items-center gap-2">
                {profile?.bannerDataUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveBanner}
                    className="rounded-full bg-slate-950/45 px-2.5 py-1 text-[10px] font-semibold text-white opacity-0 backdrop-blur-sm transition-opacity hover:bg-slate-950/65 group-hover/banner:opacity-100"
                  >
                    Reset banner
                  </button>
                )}
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-slate-950/40 px-3 py-1 text-[10px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-slate-950/60">
                  <Camera className="h-3 w-3" />
                  <span>{profile?.bannerDataUrl ? "Change banner" : "Upload banner"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleBannerSelect(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            </div>

            {/* Clean high-contrast white body */}
            <div className="px-6 pb-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pt-3.5">
                <div className="flex flex-wrap items-start gap-4">
                  {/* Clickable avatar upload (photo stays locally on device) */}
                  <label
                    className="group relative -mt-14 flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[var(--accent)] text-lg font-bold text-white shadow-md transition-transform hover:scale-[1.03]"
                    title="Click to upload profile photo (stored locally on your device)"
                  >
                    {profile?.avatarDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={profile.avatarDataUrl}
                        alt={`@${profile.username} avatar`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{initials}</span>
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-950/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                      <Camera className="h-5 w-5" />
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleAvatarSelect(e.target.files?.[0] ?? null)}
                    />
                  </label>

                  <div className="pt-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
                        @{profile?.username ?? "local_user"}
                      </h2>
                      {profile?.role && (
                        <SignalBadge label={profile.role} tone="accent" />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                      {profile?.email ?? "local@dev"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <SignalBadge label={`${workspaces.length} saved`} tone="accent" />
                  <a
                    href="#settings"
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit profile
                  </a>
                </div>
              </div>

              {/* Bio + Company / Location / Account metadata */}
              <div className="mt-4 space-y-3 border-t border-[var(--border-subtle)] pt-4 text-xs">
                {profile?.bio ? (
                  <p className="max-w-2xl leading-relaxed text-[var(--ink-secondary)]">
                    {profile.bio}
                  </p>
                ) : (
                  <p className="italic text-[var(--ink-muted)]">
                    No bio yet — click{" "}
                    <a href="#settings" className="font-medium not-italic text-[var(--accent)] hover:underline">
                      Edit profile
                    </a>{" "}
                    to add a short bio, company name, role, or photo.
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[var(--ink-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                    {profile?.company ? (
                      <strong className="font-medium text-[var(--ink-primary)]">{profile.company}</strong>
                    ) : (
                      <span className="text-[var(--ink-muted)]">No company added</span>
                    )}
                  </span>
                  {profile?.location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[var(--accent)]" />
                      {profile.location}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--signal-green)]" />
                    Ephemeral default (save optional)
                  </span>
                  {profile?.joinedAt && (
                    <span className="text-[var(--ink-muted)]">
                      Active since {profile.joinedAt}
                    </span>
                  )}
                  {inventory?.tenant_id && (
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      tenant: {inventory.tenant_id}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. SAVED CSVs, VALIDATIONS & RATINGS */}
      <section id="saved" className="scroll-mt-24">
        <Card
          title="2. Saved CSVs, Validations & Company Ratings"
          subtitle="Encrypted under your account only when you explicitly click Save on /rate. Ephemeral checks stay in memory for 60 minutes."
          action={
            <Link
              href="/rate"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              Open Company Rating →
            </Link>
          }
        >
          {!token ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 text-xs text-[var(--ink-secondary)]">
              Sign in above to view or manage saved company CSVs and ratings. Right now you are in{" "}
              <strong>Guest · Ephemeral mode</strong> — nothing is persisted on the server.
            </div>
          ) : dbOffline ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-[var(--signal-yellow-bg)] p-4 text-xs text-[var(--ink-primary)]">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-[var(--signal-yellow)]" />
              <div className="space-y-1">
                <div className="font-semibold">
                  Encrypted workspace database is offline (Docker PostgreSQL not running)
                </div>
                <p className="text-[var(--ink-secondary)]">
                  Start Docker PostgreSQL (<code>docker compose -f version2/docker-compose.yml --profile hosted up -d</code>)
                  on port <code>5433</code> to save and reload permanent encrypted CSVs &amp; ratings.
                  Ephemeral uploads and instant reports still work normally without Docker.
                </p>
              </div>
            </div>
          ) : workspaces.length === 0 ? (
            <p className="py-3 text-xs text-[var(--ink-muted)]">
              No saved CSVs or company ratings yet. Rate a company in{" "}
              <Link href="/rate" className="font-semibold text-[var(--accent)] hover:underline">
                Company Rating
              </Link>{" "}
              and click <strong>Save</strong> to store an encrypted copy here.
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
      </section>

      {/* 3. PRIVACY & DATA + SEPARATE PEER-REVIEW CONTRIBUTION UPLOAD */}
      <section id="privacy" className="scroll-mt-24">
        <Card
          title="3. Privacy & Data"
          subtitle="All your financial data stays private on your device / ephemeral RAM unless you explicitly choose to share it."
        >
          <div className="space-y-5">
            {/* Explicit opt-in toggle — strictly OFF by default */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-200/80 bg-[var(--signal-green-bg)]/60 p-4">
              <div className="max-w-xl space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
                  <Lock className="h-3.5 w-3.5 text-[var(--signal-green)]" />
                  <span>Keep data private (default) vs. share for anonymous peer review</span>
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                  Saving a company to your personal profile <strong>never</strong> shares it with us.
                  Only turning on this toggle (OFF by default) — or explicitly uploading below —
                  marks data eligible for future anonymous <code>L3</code> peer benchmarks (minimum{" "}
                  <code>k = 10</code> companies per bucket).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={effectiveOptIn}
                disabled={busy}
                onClick={() => void togglePoolConsent(!effectiveOptIn)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                  effectiveOptIn
                    ? "border-amber-300 bg-[var(--signal-yellow-bg)] text-[var(--signal-yellow)]"
                    : "border-teal-300 bg-white text-[var(--signal-green)]"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {effectiveOptIn ? "Peer-review opt-in: ON" : "Private only: ON (Default)"}
              </button>
            </div>

            {/* Separate validated upload specifically for peer review */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">
                    Explicitly Upload a Dataset for Peer Review (Optional)
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    Completely separate from your personal saved ratings. Every file is strictly
                    validated (T0–T3 format, macros/formulas blocked, scale jumps caught) so gibberish
                    cannot enter review.
                  </p>
                </div>
                <SignalBadge label="Validated before submission" tone="accent" />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]">
                  <Upload className="h-3.5 w-3.5" />
                  {peerBusy ? "Validating file..." : "Choose CSV / XLSX to validate"}
                  <input
                    type="file"
                    accept=".csv,.xlsx"
                    className="hidden"
                    onChange={(e) => void handlePeerFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                <a
                  href={api.templateUrl("minimum")}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Download minimum.csv template
                </a>
              </div>

              {peerError && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-[var(--signal-red-bg)] px-3 py-2 text-xs text-[var(--signal-red)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{peerError}</span>
                </div>
              )}

              {peerInspect && peerValidation && (
                <div className="mt-3 space-y-3 rounded-lg border border-[var(--border-subtle)] bg-white p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SignalBadge
                        label={peerValidation.valid ? "Validation Passed" : "Validation Failed"}
                        tone={peerValidation.valid ? "green" : "red"}
                      />
                      <span className="text-[11px] text-[var(--ink-secondary)]">
                        {peerInspect.row_count} year(s) · {peerValidation.error_count} error(s) ·{" "}
                        {peerValidation.warn_count} warning(s)
                      </span>
                    </div>
                    {peerValidation.valid && !peerSubmitted && (
                      <button
                        type="button"
                        onClick={() => setPeerSubmitted(true)}
                        className="rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                      >
                        Confirm Peer-Review Submission
                      </button>
                    )}
                  </div>

                  {peerValidation.issues.length > 0 && (
                    <ul className="space-y-1 text-[11px]">
                      {peerValidation.issues.map((iss, idx) => (
                        <li key={`${iss.code}-${idx}`} className="flex flex-wrap items-center gap-1.5">
                          <SignalBadge
                            label={iss.level}
                            tone={iss.level === "error" ? "red" : iss.level === "warn" ? "yellow" : "neutral"}
                          />
                          <code className="font-mono font-semibold">{iss.code}</code>
                          <span className="text-[var(--ink-secondary)]">{iss.msg}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {peerSubmitted && (
                    <div className="flex items-start gap-2 rounded-lg border border-teal-200 bg-[var(--signal-green-bg)] px-3 py-2 text-[11px] text-[var(--signal-green)]">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Validated and staged for review (note: live L3 community pooling is currently
                        dormant/off until k ≥ 10 companies are approved — no personal identifiers
                        were retained).
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Export / Cryptographic erasure (live when signed in & Postgres running) */}
            {token && !dbOffline && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="text-[11px] text-[var(--ink-muted)]">
                  KMS key: <code>{inventory?.kms_key_id ?? "local"}</code> · Full account controls:
                </div>
                <div className="flex flex-wrap gap-2">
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
            )}
          </div>
        </Card>
      </section>

      {/* 4. SETTINGS (with Edit profile as a clean subsection) */}
      <section id="settings" className="scroll-mt-24">
        <Card
          title="4. Settings"
          subtitle="Manage your profile details, local defaults for Data Lab, and account session options."
        >
          <div className="space-y-6 text-xs">
            {/* Subsection: Edit profile */}
            <form
              onSubmit={handleSaveProfile}
              className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                  <Pencil className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Edit profile
                </div>
                <span className="text-[10px] text-[var(--ink-muted)]">
                  All fields except username are optional · saved on this device
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-white p-3.5">
                <div className="flex flex-wrap items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[var(--accent)] text-sm font-bold text-white shadow-sm">
                    {profile?.avatarDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={profile.avatarDataUrl} alt="Avatar preview" className="h-full w-full object-cover" />
                    ) : (
                      initials
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]">
                      <Camera className="h-3.5 w-3.5" />
                      {profile?.avatarDataUrl ? "Change photo" : "Upload photo"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleAvatarSelect(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    {profile?.avatarDataUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        className="rounded-[var(--radius-control)] border border-red-200 px-3 py-1.5 text-xs font-medium text-[var(--signal-red)] hover:bg-[var(--signal-red-bg)]"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]">
                    <Upload className="h-3.5 w-3.5" />
                    {profile?.bannerDataUrl ? "Change banner" : "Upload banner"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleBannerSelect(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  {profile?.bannerDataUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveBanner}
                      className="rounded-[var(--radius-control)] border border-red-200 px-3 py-1.5 text-xs font-medium text-[var(--signal-red)] hover:bg-[var(--signal-red-bg)]"
                    >
                      Reset banner
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  <span className="mb-1 block font-semibold text-[var(--ink-primary)]">
                    Username / display handle
                  </span>
                  <input
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="your_username"
                    required
                    className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                  />
                </label>
                <label>
                  <span className="mb-1 flex items-center gap-1 font-semibold text-[var(--ink-primary)]">
                    <Building2 className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    Company / organization <span className="font-normal text-[var(--ink-muted)]">(optional)</span>
                  </span>
                  <input
                    value={editCompany}
                    onChange={(e) => setEditCompany(e.target.value)}
                    placeholder="e.g. Horizon Pharma Research"
                    maxLength={80}
                    className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                  />
                </label>
                <label>
                  <span className="mb-1 flex items-center gap-1 font-semibold text-[var(--ink-primary)]">
                    <Briefcase className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    Role / focus <span className="font-normal text-[var(--ink-muted)]">(optional)</span>
                  </span>
                  <input
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    placeholder="e.g. Strategy Analyst, Investor, Founder"
                    maxLength={60}
                    className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                  />
                </label>
                <label>
                  <span className="mb-1 flex items-center gap-1 font-semibold text-[var(--ink-primary)]">
                    <MapPin className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    Location <span className="font-normal text-[var(--ink-muted)]">(optional)</span>
                  </span>
                  <input
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    placeholder="e.g. Mumbai, IN"
                    maxLength={60}
                    className="w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                  />
                </label>
              </div>

              <label className="block">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    Bio <span className="font-normal text-[var(--ink-muted)]">(optional)</span>
                  </span>
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    {editBio.length}/240
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value.slice(0, 240))}
                  placeholder="Share a line about your research focus, pharma segment, or role..."
                  className="w-full resize-none rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs focus:border-[var(--accent)] focus:bg-white focus:outline-none"
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
                >
                  Save profile changes
                </button>
              </div>
            </form>

            {/* Safe Local Default Preferences */}
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                <Settings className="h-3.5 w-3.5 text-[var(--accent)]" />
                Default Upload Preferences (stored on this device)
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label>
                  <span className="mb-1 block text-[11px] text-[var(--ink-muted)]">Default Unit</span>
                  <select
                    value={prefs.unit}
                    onChange={(e) => savePreferences({ ...prefs, unit: e.target.value })}
                    className="w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                  >
                    <option value="inr_million">INR Million</option>
                    <option value="inr_crore">INR Crore</option>
                    <option value="inr_lakh">INR Lakh</option>
                    <option value="inr_thousand">INR Thousand</option>
                    <option value="inr">INR (Rupees)</option>
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-[11px] text-[var(--ink-muted)]">Default Basis</span>
                  <select
                    value={prefs.basis}
                    onChange={(e) => savePreferences({ ...prefs, basis: e.target.value })}
                    className="w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                  >
                    <option value="standalone">Standalone</option>
                    <option value="consolidated">Consolidated</option>
                  </select>
                </label>
                <label>
                  <span className="mb-1 block text-[11px] text-[var(--ink-muted)]">Default Segment</span>
                  <select
                    value={prefs.segment}
                    onChange={(e) => savePreferences({ ...prefs, segment: e.target.value })}
                    className="w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                  >
                    {SEGMENTS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Future Appearance / Language placeholders */}
            <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                <div>
                  <div className="font-semibold text-[var(--ink-primary)]">Theme</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">Light (default)</div>
                </div>
                <SignalBadge label="More coming soon" tone="neutral" />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
                <div>
                  <div className="font-semibold text-[var(--ink-primary)]">Language</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">English (default)</div>
                </div>
                <SignalBadge label="More coming soon" tone="neutral" />
              </div>
            </div>

            {settingsNote && (
              <div className="rounded-lg border border-blue-200/80 bg-[var(--accent-soft)] px-3 py-2 text-[11px] text-[var(--accent)]">
                {settingsNote}
              </div>
            )}

            {token && (
              <div className="flex justify-end border-t border-[var(--border-subtle)] pt-4">
                <button
                  type="button"
                  onClick={signOut}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-red-200 px-4 py-2 text-xs font-semibold text-[var(--signal-red)] hover:bg-[var(--signal-red-bg)]"
                >
                  <LogOut className="h-3.5 w-3.5" /> Log out
                </button>
              </div>
            )}
          </div>
        </Card>
      </section>
    </div>
  );
}
