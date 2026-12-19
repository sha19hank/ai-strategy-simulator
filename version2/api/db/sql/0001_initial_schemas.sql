-- Version 2 (Phase 2) — Initial PostgreSQL 16 Schemas, Roles & Row-Level Security
-- Schemas: benchmark, entity, tenant, pool (Blueprint v3 §24.1)

CREATE SCHEMA IF NOT EXISTS benchmark;
CREATE SCHEMA IF NOT EXISTS entity;
CREATE SCHEMA IF NOT EXISTS tenant;
CREATE SCHEMA IF NOT EXISTS pool;

-- ---------------------------------------------------------------------------
-- Dedicated non-superuser, NOBYPASSRLS roles
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'v2_benchmark_role') THEN
        CREATE ROLE v2_benchmark_role NOLOGIN NOBYPASSRLS;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'v2_tenant_role') THEN
        CREATE ROLE v2_tenant_role NOLOGIN NOBYPASSRLS;
    END IF;
    -- Allow migration/dev owner to test and switch into scoped roles via SET LOCAL ROLE
    EXECUTE format('GRANT v2_benchmark_role TO %I', current_user);
    EXECUTE format('GRANT v2_tenant_role TO %I', current_user);
END $$;

-- ---------------------------------------------------------------------------
-- Public / shared benchmark metadata (zero private tenant rows)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS benchmark.snapshot_meta (
    pack_id        TEXT PRIMARY KEY,
    data_version   TEXT NOT NULL,
    spec_hash      TEXT NOT NULL,
    status         TEXT NOT NULL DEFAULT 'active',
    published_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS entity.reference_entities (
    entity_id      TEXT PRIMARY KEY,
    pack_id        TEXT NOT NULL,
    segment        TEXT NOT NULL,
    display_name   TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Private tenant schema (every table enforces FORCE ROW LEVEL SECURITY)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenant.tenants (
    tenant_id      TEXT PRIMARY KEY,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant.tenant_keys (
    tenant_id      TEXT PRIMARY KEY REFERENCES tenant.tenants(tenant_id) ON DELETE CASCADE,
    wrapped_dek    BYTEA NOT NULL,
    kms_key_id     TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant.workspaces (
    workspace_id       TEXT PRIMARY KEY,
    tenant_id          TEXT NOT NULL REFERENCES tenant.tenants(tenant_id) ON DELETE CASCADE,
    label_ciphertext   BYTEA NOT NULL,
    label_nonce        BYTEA NOT NULL,
    payload_ciphertext BYTEA NOT NULL,
    payload_nonce      BYTEA NOT NULL,
    aad_version        INTEGER NOT NULL DEFAULT 1,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workspaces_tenant ON tenant.workspaces(tenant_id);

CREATE TABLE IF NOT EXISTS tenant.consent_log (
    consent_id     BIGSERIAL PRIMARY KEY,
    tenant_id      TEXT NOT NULL REFERENCES tenant.tenants(tenant_id) ON DELETE CASCADE,
    scope          TEXT NOT NULL,
    granted        BOOLEAN NOT NULL,
    policy_version TEXT NOT NULL,
    recorded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_consent_tenant ON tenant.consent_log(tenant_id);

-- Append-only guard: UPDATE forbidden on consent_log (DELETE allowed for hard erasure)
CREATE OR REPLACE FUNCTION tenant.prevent_consent_update()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'tenant.consent_log is append-only; UPDATE is prohibited';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_consent_no_update ON tenant.consent_log;
CREATE TRIGGER trg_consent_no_update
    BEFORE UPDATE ON tenant.consent_log
    FOR EACH ROW EXECUTE FUNCTION tenant.prevent_consent_update();

-- Non-PII deletion receipt table (stores one-way SHA-256 hash, never raw tenant_id)
CREATE TABLE IF NOT EXISTS tenant.deletion_receipts (
    receipt_id          TEXT PRIMARY KEY,
    tenant_hash         TEXT NOT NULL,
    receipt_hash        TEXT NOT NULL,
    deleted_workspaces  INTEGER NOT NULL,
    deleted_consents    INTEGER NOT NULL,
    dek_destroyed       BOOLEAN NOT NULL,
    erased_at_utc       TIMESTAMPTZ NOT NULL
);

-- ---------------------------------------------------------------------------
-- Community pool (L3, dormant / opt-in only, zero raw tenant financial rows)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pool.contributions (
    contribution_id  BIGSERIAL PRIMARY KEY,
    pack_id          TEXT NOT NULL,
    fy               INTEGER NOT NULL,
    segment          TEXT NOT NULL,
    metrics_band     JSONB NOT NULL,
    contributor_hash TEXT NOT NULL,
    opt_in_verified  BOOLEAN NOT NULL CHECK (opt_in_verified = TRUE),
    contributed_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Enable & force fail-closed Row-Level Security on private tenant tables
-- ---------------------------------------------------------------------------
ALTER TABLE tenant.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant.tenants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_tenants_iso ON tenant.tenants;
CREATE POLICY p_tenants_iso ON tenant.tenants
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''))
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''));

ALTER TABLE tenant.tenant_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant.tenant_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_tenant_keys_iso ON tenant.tenant_keys;
CREATE POLICY p_tenant_keys_iso ON tenant.tenant_keys
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''))
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''));

ALTER TABLE tenant.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant.workspaces FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_workspaces_iso ON tenant.workspaces;
CREATE POLICY p_workspaces_iso ON tenant.workspaces
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''))
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''));

ALTER TABLE tenant.consent_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant.consent_log FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS p_consent_iso ON tenant.consent_log;
CREATE POLICY p_consent_iso ON tenant.consent_log
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''))
    WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''));

-- ---------------------------------------------------------------------------
-- Least-privilege grants (benchmark role has ZERO access to tenant.*)
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA benchmark, entity TO v2_benchmark_role;
GRANT SELECT ON ALL TABLES IN SCHEMA benchmark, entity TO v2_benchmark_role;
REVOKE ALL ON SCHEMA tenant FROM v2_benchmark_role;
REVOKE ALL ON ALL TABLES IN SCHEMA tenant FROM v2_benchmark_role;
REVOKE ALL ON SCHEMA pool FROM v2_benchmark_role;

GRANT USAGE ON SCHEMA benchmark, entity, tenant, pool TO v2_tenant_role;
GRANT SELECT ON ALL TABLES IN SCHEMA benchmark, entity TO v2_tenant_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant.tenants, tenant.tenant_keys, tenant.workspaces TO v2_tenant_role;
GRANT SELECT, INSERT, DELETE ON tenant.consent_log TO v2_tenant_role;
REVOKE UPDATE ON tenant.consent_log FROM v2_tenant_role;
GRANT USAGE, SELECT ON SEQUENCE tenant.consent_log_consent_id_seq TO v2_tenant_role;
GRANT INSERT ON tenant.deletion_receipts TO v2_tenant_role;
GRANT INSERT ON pool.contributions TO v2_tenant_role;
GRANT USAGE, SELECT ON SEQUENCE pool.contributions_contribution_id_seq TO v2_tenant_role;
