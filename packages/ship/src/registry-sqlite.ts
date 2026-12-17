/**
 * Map B — optional SQLite backing for CP file registry (opt-in via RN_CP_REGISTRY=sqlite).
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { DeliveryRegistry } from "./candidate-store.js";
import type { CandidateMetadata } from "./types.js";

const DELIVERY_STATE_DIR = ".rn/delivery";
const REGISTRY_FILE = "registry.json";

export const REGISTRY_SQLITE_FILE = "registry.sqlite";

export function useSqliteRegistry(): boolean {
  return process.env.RN_CP_REGISTRY?.trim().toLowerCase() === "sqlite";
}

function sqlitePath(projectRoot: string): string {
  return path.join(projectRoot, DELIVERY_STATE_DIR, REGISTRY_SQLITE_FILE);
}

/** Logical ops schema after migration 002 (install_events / quality / cp_audit). */
export const REGISTRY_OPS_SCHEMA_VERSION = 2;

function applyOpsSchema002(db: DatabaseSync): void {
  db.exec(`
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
  `);
}

function openDb(projectRoot: string): DatabaseSync {
  const file = sqlitePath(projectRoot);
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(`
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
  `);
  const row = db
    .prepare("SELECT value FROM registry_meta WHERE key = 'schemaVersion'")
    .get() as { value: string } | undefined;
  if (!row) {
    db.prepare(
      "INSERT INTO registry_meta (key, value) VALUES ('schemaVersion', '1')",
    ).run();
  }
  // Always idempotent-apply ops tables (migration 002 / #401).
  applyOpsSchema002(db);
  return db;
}

/** Expose open for ops dual-write when RN_CP_REGISTRY=sqlite. */
export function openRegistrySqlite(projectRoot: string): DatabaseSync {
  return openDb(projectRoot);
}

function importJsonIfPresent(projectRoot: string, db: DatabaseSync): void {
  const jsonPath = path.join(projectRoot, DELIVERY_STATE_DIR, REGISTRY_FILE);
  if (!existsSync(jsonPath)) return;
  const count = db.prepare("SELECT COUNT(*) AS n FROM candidates").get() as {
    n: number;
  };
  if (count.n > 0) return;
  const parsed = JSON.parse(readFileSync(jsonPath, "utf8")) as DeliveryRegistry;
  saveRegistrySqlite(projectRoot, parsed, db);
}

export function loadRegistrySqlite(projectRoot: string): DeliveryRegistry {
  const db = openDb(projectRoot);
  importJsonIfPresent(projectRoot, db);
  const staging = (
    db
      .prepare(
        "SELECT metadata_json FROM candidates WHERE lane = 'staging' ORDER BY rowid",
      )
      .all() as Array<{ metadata_json: string }>
  ).map((r) => JSON.parse(r.metadata_json) as CandidateMetadata);
  const production = (
    db
      .prepare(
        "SELECT metadata_json FROM candidates WHERE lane = 'production' ORDER BY rowid",
      )
      .all() as Array<{ metadata_json: string }>
  ).map((r) => JSON.parse(r.metadata_json) as CandidateMetadata);
  const gray = (
    db
      .prepare(
        "SELECT metadata_json FROM candidates WHERE lane = 'gray' ORDER BY rowid",
      )
      .all() as Array<{ metadata_json: string }>
  ).map((r) => JSON.parse(r.metadata_json) as CandidateMetadata);
  const blocked = (
    db
      .prepare("SELECT record_json FROM blocked ORDER BY rowid")
      .all() as Array<{ record_json: string }>
  ).map((r) => JSON.parse(r.record_json) as DeliveryRegistry["blocked"][number]);
  const kills = (
    db
      .prepare("SELECT record_json FROM kills ORDER BY rowid")
      .all() as Array<{ record_json: string }>
  ).map((r) => JSON.parse(r.record_json) as DeliveryRegistry["kills"][number]);
  const pauses = (
    db
      .prepare("SELECT record_json FROM pauses ORDER BY rowid")
      .all() as Array<{ record_json: string }>
  ).map((r) => JSON.parse(r.record_json) as DeliveryRegistry["pauses"][number]);
  const rollouts = (
    db
      .prepare("SELECT record_json FROM rollouts ORDER BY rowid")
      .all() as Array<{ record_json: string }>
  ).map(
    (r) => JSON.parse(r.record_json) as DeliveryRegistry["rollouts"][number],
  );
  const devices = (
    db
      .prepare("SELECT record_json FROM devices")
      .all() as Array<{ record_json: string }>
  ).map(
    (r) =>
      JSON.parse(r.record_json) as Record<
        string,
        DeliveryRegistry["devices"][string]
      >,
  );
  const deviceRecord: DeliveryRegistry["devices"] = {};
  for (const d of devices) {
    for (const [serial, rec] of Object.entries(d)) deviceRecord[serial] = rec;
  }
  const verRow = db
    .prepare("SELECT value FROM registry_meta WHERE key = 'schemaVersion'")
    .get() as { value: string } | undefined;
  const schemaVersion = Number(verRow?.value) || REGISTRY_OPS_SCHEMA_VERSION;
  return {
    schemaVersion: schemaVersion as 1,
    staging,
    production,
    gray,
    blocked,
    kills,
    pauses,
    rollouts,
    revocations: [],
    devices: deviceRecord,
  };
}

export function saveRegistrySqlite(
  projectRoot: string,
  registry: DeliveryRegistry,
  existingDb?: DatabaseSync,
): void {
  const db = existingDb ?? openDb(projectRoot);
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM candidates").run();
    db.prepare("DELETE FROM blocked").run();
    db.prepare("DELETE FROM kills").run();
    db.prepare("DELETE FROM pauses").run();
    db.prepare("DELETE FROM rollouts").run();
    db.prepare("DELETE FROM devices").run();
    const insertCandidate = db.prepare(
      "INSERT INTO candidates (lane, digest, metadata_json) VALUES (?, ?, ?)",
    );
    for (const c of registry.staging) {
      insertCandidate.run("staging", c.digest, JSON.stringify(c));
    }
    for (const c of registry.production) {
      insertCandidate.run("production", c.digest, JSON.stringify(c));
    }
    for (const c of registry.gray ?? []) {
      insertCandidate.run("gray", c.digest, JSON.stringify(c));
    }
    const insertDevice = db.prepare(
      "INSERT INTO devices (serial, record_json) VALUES (?, ?)",
    );
    for (const [serial, rec] of Object.entries(registry.devices ?? {})) {
      insertDevice.run(serial, JSON.stringify({ [serial]: rec }));
    }
    const insertBlocked = db.prepare(
      "INSERT INTO blocked (digest, record_json) VALUES (?, ?)",
    );
    for (const b of registry.blocked) {
      insertBlocked.run(b.digest, JSON.stringify(b));
    }
    const insertKill = db.prepare(
      "INSERT INTO kills (business_module, record_json) VALUES (?, ?)",
    );
    for (const k of registry.kills ?? []) {
      insertKill.run(k.business_module, JSON.stringify(k));
    }
    const insertPause = db.prepare(
      "INSERT INTO pauses (business_module, record_json) VALUES (?, ?)",
    );
    for (const p of registry.pauses ?? []) {
      insertPause.run(p.business_module, JSON.stringify(p));
    }
    const insertRollout = db.prepare(
      "INSERT INTO rollouts (digest, record_json) VALUES (?, ?)",
    );
    for (const r of registry.rollouts ?? []) {
      insertRollout.run(r.digest, JSON.stringify(r));
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function registryStoragePath(projectRoot: string): string {
  return useSqliteRegistry()
    ? sqlitePath(projectRoot)
    : path.join(projectRoot, DELIVERY_STATE_DIR, REGISTRY_FILE);
}
