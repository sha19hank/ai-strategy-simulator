import type {
  AccountInventoryResponse,
  AdvisorResult,
  BenchmarksResponse,
  ColumnMapping,
  CompanyRatingResponse,
  DataRequirementsResponse,
  DeletionReceipt,
  DevTokenResponse,
  IndustryOverview,
  InspectUploadResponse,
  MethodologySpecResponse,
  MetricSeriesResponse,
  PeersPreviewResponse,
  SampleArchetypeMeta,
  SavedWorkspaceSummary,
  SessionMetaResponse,
  ValidateUploadResponse,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:8000";

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    cache: "no-store",
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body instanceof FormData ? {} : init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const problem = (await res.json()) as { detail?: string; title?: string };
      if (problem.detail) detail = problem.detail;
      else if (problem.title) detail = problem.title;
    } catch {
      // keep HTTP status text
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export const api = {
  getOverview: (industryId = "pharma_in") =>
    fetchJson<IndustryOverview>(`/v1/industries/${industryId}/overview`),
  getMetricSeries: (metric: string, industryId = "pharma_in") =>
    fetchJson<MetricSeriesResponse>(`/v1/industries/${industryId}/metrics/${metric}`),
  getBenchmarks: (fy = 2025, industryId = "pharma_in") =>
    fetchJson<BenchmarksResponse>(`/v1/industries/${industryId}/benchmarks?fy=${fy}`),
  getMethodologySpec: (version = "0.2.0") =>
    fetchJson<MethodologySpecResponse>(`/v1/methodology/spec/${version}`),
  getDataRequirements: () => fetchJson<DataRequirementsResponse>("/v1/data-requirements"),
  templateUrl: (tier: "minimum" | "full") => `${API_BASE_URL}/v1/templates/${tier}.csv`,

  mapHeaders: (headers: string[]) =>
    fetchJson<{ mappings: ColumnMapping[] }>("/v1/data-lab/map", {
      method: "POST",
      body: JSON.stringify({ headers }),
    }),
  advise: (haveFields: string[], nYears: number) =>
    fetchJson<AdvisorResult>("/v1/data-lab/advise", {
      method: "POST",
      body: JSON.stringify({ have_fields: haveFields, n_years: nYears }),
    }),
  inspectFile: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return fetchJson<InspectUploadResponse>("/v1/data-lab/inspect", {
      method: "POST",
      body: fd,
    });
  },
  inspectText: (text: string) =>
    fetchJson<InspectUploadResponse>("/v1/data-lab/inspect-text", {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  transposeTable: (headers: string[], rows: Array<Record<string, string | number | null>>) =>
    fetchJson<InspectUploadResponse>("/v1/data-lab/transpose", {
      method: "POST",
      body: JSON.stringify({ headers, rows }),
    }),
  validateData: (payload: {
    rows: Array<Record<string, string | number | null>>;
    column_map: Record<string, string>;
    unit: string;
    basis: string;
    statement_status: string;
    segment: string | null;
    company_name: string | null;
  }) =>
    fetchJson<ValidateUploadResponse>("/v1/data-lab/validate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteSession: (sessionId: string) =>
    fetchJson<{ deleted: boolean; session_id: string }>(`/v1/sessions/${sessionId}`, {
      method: "DELETE",
    }),
  listArchetypes: () =>
    fetchJson<{ archetypes: SampleArchetypeMeta[] }>("/v1/sessions/archetypes"),
  createDemoSession: (archetype = "demopharma") =>
    fetchJson<SessionMetaResponse & { ttl_seconds: number; archetype?: string }>(
      `/v1/sessions/demo?archetype=${encodeURIComponent(archetype)}`,
      { method: "POST" }
    ),
  getSessionMeta: (sessionId: string) =>
    fetchJson<SessionMetaResponse>(`/v1/sessions/${sessionId}`),
  rateSession: (sessionId: string, fy: number, y0?: number | null) =>
    fetchJson<CompanyRatingResponse>(`/v1/sessions/${sessionId}/rate`, {
      method: "POST",
      body: JSON.stringify({ fy, y0: y0 ?? null }),
    }),
  reportCsvUrl: (sessionId: string, fy: number) =>
    `${API_BASE_URL}/v1/sessions/${sessionId}/report.csv?fy=${fy}`,
  reportHtmlUrl: (sessionId: string, fy: number, y0?: number | null) =>
    `${API_BASE_URL}/v1/sessions/${sessionId}/report.html?fy=${fy}${y0 ? `&y0=${y0}` : ""}`,

  getDevToken: (emailAlias: string) =>
    fetchJson<DevTokenResponse>("/v1/auth/dev-token", {
      method: "POST",
      body: JSON.stringify({ email_alias: emailAlias }),
    }),
  saveWorkspace: (token: string, sessionId: string, label: string) =>
    fetchJson<{ workspace_id: string; label: string; privacy_mode: string }>("/v1/workspaces", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ session_id: sessionId, label }),
    }),
  listWorkspaces: (token: string) =>
    fetchJson<{ workspaces: SavedWorkspaceSummary[] }>("/v1/workspaces", {
      headers: { Authorization: `Bearer ${token}` },
    }),
  loadWorkspace: (token: string, workspaceId: string) =>
    fetchJson<SessionMetaResponse & { workspace_id: string }>(
      `/v1/workspaces/${workspaceId}/load`,
      { method: "POST", headers: { Authorization: `Bearer ${token}` } }
    ),
  deleteWorkspace: (token: string, workspaceId: string) =>
    fetchJson<{ deleted: boolean; workspace_id: string }>(`/v1/workspaces/${workspaceId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    }),
  getAccountInventory: (token: string) =>
    fetchJson<AccountInventoryResponse>("/v1/account/inventory", {
      headers: { Authorization: `Bearer ${token}` },
    }),
  recordConsent: (token: string, scope: string, granted: boolean) =>
    fetchJson<{ consent_id: number; scope: string; granted: boolean }>("/v1/account/consent", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ scope, granted, policy_version: "v1" }),
    }),
  exportAccount: (token: string) =>
    fetchJson<Record<string, unknown>>("/v1/account/export", {
      headers: { Authorization: `Bearer ${token}` },
    }),
  deleteAccount: (token: string) =>
    fetchJson<DeletionReceipt>("/v1/account", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    }),
  getPeersPreview: () => fetchJson<PeersPreviewResponse>("/v1/peers/preview"),
};
