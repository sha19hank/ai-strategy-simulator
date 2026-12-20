export type DisplayMode = "derived_only" | "full";

export interface IndustrySeriesRow {
  fy: number;
  count: number;
  coverage_ratio: number;
  status: "audited" | "provisional" | string;
  basis: "average" | "closing" | string;
  cmie_roe_target: number | null;
  roe: number | null;
  pm: number | null;
  op_margin: number | null;
  ebit_margin: number | null;
  int_burden: number | null;
  tax_burden: number | null;
  at: number | null;
  em: number | null;
  roa: number | null;
  de: number | null;
  icr: number | null;
  current_ratio: number | null;
  cfo_pat: number | null;
  rd_sales: number | null;
  inv_days: number | null;
  rec_days: number | null;
  sales_growth: number | null;
  raw_aggregates?: Record<string, number>;
}

export interface CoverageRibbonPoint {
  fy: number;
  count: number;
  coverage_ratio: number;
  status: string;
}

export interface BoundedHhiPoint {
  fy: number;
  hhi_lower: number;
  hhi_upper: number;
  panel_coverage_pct: number;
  s_max_pct: number;
  n_firms: number;
}

export interface RegimeBreak {
  fy: number;
  code: string;
  label: string;
  note: string;
}

export interface IndustryOverview {
  industry_id: string;
  display_name: string;
  cmie_display_mode: DisplayMode;
  headline_fy: number;
  headline_signals: IndustrySeriesRow;
  lmdi_3f_closing: {
    y0: number;
    y1: number;
    components_pp: { at: number; pm: number; em: number; total: number } | null;
  };
  coverage_ribbon: CoverageRibbonPoint[];
  provisional_years: number[];
  bounded_hhi: BoundedHhiPoint[];
  regime_breaks: RegimeBreak[];
  caveats: string[];
  wacc_band_pct: [number, number];
  series: IndustrySeriesRow[];
  provenance: {
    data_version: string;
    pack_spec_hash: string;
    method_version: string;
    spec_hash: string;
  };
}

export interface MetricSeriesPoint {
  fy: number;
  value: number | null;
  basis?: string;
  unit?: string;
  status: string;
  coverage_ratio: number;
}

export interface MetricSeriesResponse {
  industry_id: string;
  metric: string;
  cmie_display_mode: DisplayMode;
  points: MetricSeriesPoint[];
}

export interface BenchmarkIndicator {
  pillar: string;
  direction: number;
  value: number;
  sigma: number;
  floor: number;
  tau: number;
  n_obs: number;
}

export interface BenchmarksResponse {
  industry_id: string;
  fy: number;
  benchmark_id: string;
  level: string;
  dispersion_source: string;
  dispersion_basis: string;
  coverage_ratio: number;
  status: string;
  mean_firm_sales?: number;
  em_benchmark: number | null;
  roa_benchmark: number | null;
  cmie_display_mode: DisplayMode;
  provider_meta: {
    provider: string;
    fallback_used: boolean;
    warnings: string[];
  };
  indicators: Record<string, BenchmarkIndicator>;
  provenance: {
    data_version: string;
    method_version: string;
    spec_hash: string;
  };
}

export interface MethodologySpecResponse {
  version: string;
  spec_hash: string;
  metric_registry_hash: string;
  metric_count: number;
  spec: Record<string, unknown>;
}

export interface DataRequirementsResponse {
  tiers: Record<string, string[]>;
  unlock_rules: Record<string, { required_fields: string[]; min_years: number }>;
  fields: Array<Record<string, string>>;
}

export interface ColumnMapping {
  raw_header: string;
  canonical_field: string | null;
  match_type: "exact" | "synonym" | "none" | string;
  confidence: number;
}

export interface AdvisorResult {
  indicators: Record<string, { unlocked: boolean; missing_fields: string[]; needs_years: number }>;
  pillars_rateable: string[];
  estimated_completeness: number;
  overall_rateable: boolean;
  next_best_fields: string[];
}

export interface InspectUploadResponse {
  file_type: string;
  row_count: number;
  headers: string[];
  mappings: ColumnMapping[];
  rows: Array<Record<string, string | number | null>>;
  advisor: AdvisorResult;
  suggested_unit?: string | null;
  likely_transposed?: boolean;
}

export interface ValidationIssue {
  level: "error" | "warn" | "info" | string;
  code: string;
  msg: string;
  fy: number | null;
}

export interface ValidateUploadResponse {
  valid: boolean;
  error_count: number;
  warn_count: number;
  issues: ValidationIssue[];
  advisor: AdvisorResult;
  normalized_rows: Array<Record<string, string | number | null>>;
  session_id: string | null;
  privacy_mode: string;
  ttl_seconds: number | null;
}

export interface SessionMetaResponse {
  session_id: string;
  company_name: string;
  available_fys: number[];
  basis: string;
  statement_status: string;
  segment: string | null;
  privacy_mode: string;
}

export interface RatedIndicator {
  value: number | null;
  benchmark: number | null;
  gap: number | null;
  tau: number | null;
  colour: "Green" | "Yellow" | "Red" | "n/a" | string;
  probs: Record<string, number>;
  modal_prob: number;
  dispersion_source: string;
  x_to_green: number | null;
  flag?: string;
  display?: string;
  tag?: string;
  critical_breach?: boolean;
}

export interface RatedPillar {
  score: number;
  colour: string;
  n: number;
  gated: boolean;
  forced?: string;
}

export interface RatingInsight {
  code: string;
  severity: "info" | "attention" | "critical" | string;
  title: string;
  body: string;
  related_metrics: string[];
}

export interface TwoLevelRow {
  factor: string;
  industry_pp: number;
  specific_pp: number;
  total_pp: number;
}

export interface TauBreakdownEntry {
  kappa: number;
  sigma: number;
  kappa_sigma: number;
  floor: number;
  rel_10: number;
  tau: number;
  driver: string;
  colour: string;
  n_obs: number;
  direction: number;
  pillar: string;
}

export interface PillarMemberEntry {
  indicator: string;
  colour: string;
  score: number;
}

export interface SampleArchetypeMeta {
  id: string;
  label: string;
  company_name: string;
  segment: string;
  statement_status: string;
  tagline: string;
}

export interface CompanyRatingResponse {
  session_id: string;
  company_name: string;
  available_fys: number[];
  segment: string | null;
  statement_status: string;
  accounting_basis: string;
  rating: {
    fy: number;
    basis: string;
    overall: string;
    partial: string[];
    pillars: Record<string, RatedPillar>;
    indicators: Record<string, RatedIndicator>;
    confidence: number;
    confidence_label: string;
    confidence_components: Record<string, number>;
    notes: string[];
    method_version: string;
    spec_hash: string;
    engine_version: string;
    data_version: string;
    benchmark_id: string;
    dispersion_source: string;
    dispersion_basis: string;
    privacy_mode: string;
  };
  insights: RatingInsight[];
  relative_dupont: Record<string, number> | null;
  two_level_attribution: {
    y0: number;
    y1: number;
    rows: TwoLevelRow[];
  } | null;
  comparison_series?: Array<Record<string, number | string | null>>;
  regime_breaks?: RegimeBreak[];
  tau_breakdown?: Record<string, TauBreakdownEntry>;
  pillar_members?: Record<string, PillarMemberEntry[]>;
  overall_trace?: {
    overall: string;
    summary: string;
    counts: {
      pillars_rated: number;
      n_green: number;
      n_yellow: number;
      n_red: number;
      strength: string;
      profitability: string;
      partial: boolean;
    };
    rules: Array<{ id: string; label: string; matched: boolean; actual: string }>;
    overrides: Array<{ scope: string; effect: string; reason: string }>;
  };
  caveats: string[];
}

export interface DevTokenResponse {
  access_token: string;
  token_type: string;
  tenant_id: string;
  oidc_mode: string;
}

export interface SavedWorkspaceSummary {
  workspace_id: string;
  label: string;
  years: number[];
  basis: string;
  statement_status: string;
}

export interface AccountInventoryResponse {
  tenant_id: string;
  saved_workspace_count: number;
  pool_opt_in: boolean;
  l3_feature_enabled: boolean;
  kms_key_id: string;
  oidc_mode: string;
  default_privacy_mode: string;
}

export interface DeletionReceipt {
  receipt_id: string;
  tenant_hash: string;
  receipt_hash: string;
  deleted_workspaces: number;
  deleted_consents: number;
  dek_destroyed: boolean;
  erased_at_utc: string;
}

export interface PeerGroupPreview {
  segment: string;
  label: string;
  description: string;
  segment_match_weight: number;
  l2_status: string;
  peer_count: number;
}

export interface PeersPreviewResponse {
  l2_enabled: boolean;
  l2_note: string;
  min_peers_band_with_warning: number;
  min_peers_full_rating: number;
  winsorize_quantiles: number[];
  l3_enabled: boolean;
  l3_k_min: number;
  l3_note: string;
  peer_groups_hash: string;
  groups: PeerGroupPreview[];
}
