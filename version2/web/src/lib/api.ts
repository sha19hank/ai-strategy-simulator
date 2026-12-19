import type {
  BenchmarksResponse,
  DataRequirementsResponse,
  IndustryOverview,
  MethodologySpecResponse,
  MetricSeriesResponse,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://127.0.0.1:8000";

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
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
};
