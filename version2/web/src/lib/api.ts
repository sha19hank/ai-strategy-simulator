import type {
  AdvisorResult,
  BenchmarksResponse,
  ColumnMapping,
  CompanyRatingResponse,
  DataRequirementsResponse,
  IndustryOverview,
  InspectUploadResponse,
  MethodologySpecResponse,
  MetricSeriesResponse,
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
  createDemoSession: () =>
    fetchJson<SessionMetaResponse & { ttl_seconds: number }>("/v1/sessions/demo", {
      method: "POST",
    }),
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
};
