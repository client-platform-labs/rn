-- Ops console closed-loop tables (Postgres) — same logical model as sqlite/002

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS install_events (
  id BIGSERIAL PRIMARY KEY,
  digest TEXT NOT NULL,
  lane TEXT NOT NULL CHECK (lane IN ('staging', 'production', 'gray')),
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
  device_serial TEXT,
  actor TEXT NOT NULL DEFAULT 'agent',
  result TEXT NOT NULL CHECK (result IN ('success', 'failure', 'dry_run')),
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_install_events_digest ON install_events (digest);
CREATE INDEX IF NOT EXISTS idx_install_events_created ON install_events (created_at);

CREATE TABLE IF NOT EXISTS quality_signals (
  id BIGSERIAL PRIMARY KEY,
  business_module TEXT NOT NULL,
  update_id TEXT,
  digest TEXT,
  signal_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'error',
  payload_json TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'device',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cleared_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_quality_signals_module ON quality_signals (business_module);
CREATE INDEX IF NOT EXISTS idx_quality_signals_digest ON quality_signals (digest);
CREATE INDEX IF NOT EXISTS idx_quality_signals_open ON quality_signals (cleared_at);

CREATE TABLE IF NOT EXISTS cp_audit_events (
  id BIGSERIAL PRIMARY KEY,
  action TEXT NOT NULL,
  actor TEXT,
  digest TEXT,
  business_module TEXT,
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cp_audit_created ON cp_audit_events (created_at);
CREATE INDEX IF NOT EXISTS idx_cp_audit_action ON cp_audit_events (action);

INSERT INTO schema_migrations (version, name) VALUES (2, '002_ops_install_audit_quality')
ON CONFLICT (version) DO NOTHING;

INSERT INTO registry_meta (key, value) VALUES ('schemaVersion', '2')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
