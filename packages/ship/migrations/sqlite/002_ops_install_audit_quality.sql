-- Ops console closed-loop tables (SQLite) — host install audit + quality + queryable CP audit
-- Bumps logical ops schema; keeps registry_meta.schemaVersion for legacy readers.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS install_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  digest TEXT NOT NULL,
  lane TEXT NOT NULL CHECK (lane IN ('staging', 'production', 'gray')),
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
  device_serial TEXT,
  actor TEXT NOT NULL DEFAULT 'agent',
  result TEXT NOT NULL CHECK (result IN ('success', 'failure', 'dry_run')),
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_install_events_digest ON install_events (digest);
CREATE INDEX IF NOT EXISTS idx_install_events_created ON install_events (created_at);

CREATE TABLE IF NOT EXISTS quality_signals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_module TEXT NOT NULL,
  update_id TEXT,
  digest TEXT,
  signal_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'error',
  payload_json TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT 'device',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  cleared_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_quality_signals_module ON quality_signals (business_module);
CREATE INDEX IF NOT EXISTS idx_quality_signals_digest ON quality_signals (digest);
CREATE INDEX IF NOT EXISTS idx_quality_signals_open ON quality_signals (cleared_at);

CREATE TABLE IF NOT EXISTS cp_audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  actor TEXT,
  digest TEXT,
  business_module TEXT,
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cp_audit_created ON cp_audit_events (created_at);
CREATE INDEX IF NOT EXISTS idx_cp_audit_action ON cp_audit_events (action);

INSERT OR IGNORE INTO schema_migrations (version, name) VALUES (2, '002_ops_install_audit_quality');
INSERT OR REPLACE INTO registry_meta (key, value) VALUES ('schemaVersion', '2');
