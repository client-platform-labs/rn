-- CP registry baseline (Postgres) — same logical model as sqlite/001
-- Enterprise automation: psql -v ON_ERROR_STOP=1 -f ...

CREATE TABLE IF NOT EXISTS registry_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS candidates (
  lane TEXT NOT NULL CHECK (lane IN ('staging', 'production', 'gray')),
  digest TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  PRIMARY KEY (lane, digest)
);

CREATE TABLE IF NOT EXISTS devices (
  serial TEXT PRIMARY KEY,
  record_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS blocked (
  digest TEXT PRIMARY KEY,
  record_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kills (
  business_module TEXT PRIMARY KEY,
  record_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pauses (
  business_module TEXT PRIMARY KEY,
  record_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rollouts (
  digest TEXT PRIMARY KEY,
  record_json TEXT NOT NULL
);

INSERT INTO registry_meta (key, value) VALUES ('schemaVersion', '1')
ON CONFLICT (key) DO NOTHING;
