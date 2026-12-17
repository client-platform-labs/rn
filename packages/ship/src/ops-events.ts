/**
 * Ops closed-loop events (#394 / #388): install audit + CP audit query.
 * v1 storage = JSONL / log files under .rn/delivery (Agent USB bypass compatible).
 * SQL migrations 002 remain the enterprise dialect target; HTTP is the contract.
 */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
} from "node:fs";
import path from "node:path";

import { ensureDeliveryDir } from "./candidate-store.js";
import {
  openRegistrySqlite,
  useSqliteRegistry,
} from "./registry-sqlite.js";

export const INSTALL_AUDIT_FILE = "install-audit.jsonl";

export type InstallEventResult = "success" | "failure" | "dry_run";

export type InstallEvent = {
  digest: string;
  lane: "staging" | "production" | "gray";
  platform: "android" | "ios";
  device_serial?: string;
  actor: string;
  result: InstallEventResult;
  detail: Record<string, unknown>;
  created_at: string;
};

export type CpAuditQueryEvent = {
  ts: string;
  method: string;
  path: string;
  actor: string;
  outcome: "ok" | "denied" | "error";
  detail?: string;
  tenant?: string;
};

export function installAuditPath(projectRoot: string): string {
  return path.join(ensureDeliveryDir(projectRoot), INSTALL_AUDIT_FILE);
}

function auditLogPath(projectRoot: string): string {
  return path.join(projectRoot, ".rn", "distribution-lab", "logs", "cp-audit.log");
}

function asLane(raw: unknown): InstallEvent["lane"] {
  if (raw === "production" || raw === "gray") return raw;
  return "staging";
}

function asPlatform(raw: unknown): InstallEvent["platform"] {
  return raw === "ios" ? "ios" : "android";
}

function asResult(raw: unknown, ok?: unknown, action?: unknown): InstallEventResult {
  if (raw === "success" || raw === "failure" || raw === "dry_run") return raw;
  if (action === "dry-run" || action === "dry_run") return "dry_run";
  if (ok === false) return "failure";
  if (ok === true) return "success";
  return "success";
}

/** Normalize Agent jsonl rows and POST bodies into InstallEvent. */
export function normalizeInstallEvent(
  raw: Record<string, unknown>,
): InstallEvent {
  const digest = String(raw.digest ?? "").trim();
  if (!digest) {
    throw new Error("install event requires digest");
  }
  const created =
    typeof raw.created_at === "string"
      ? raw.created_at
      : typeof raw.ts === "string"
        ? raw.ts
        : new Date().toISOString();
  const detail =
    raw.detail && typeof raw.detail === "object" && !Array.isArray(raw.detail)
      ? (raw.detail as Record<string, unknown>)
      : {};
  const passthrough: Record<string, unknown> = { ...detail };
  for (const k of [
    "action",
    "ok",
    "apk",
    "path",
    "release_id",
    "artifact_kind",
    "adb_exit",
    "adb_out",
  ]) {
    if (raw[k] !== undefined && passthrough[k] === undefined) {
      passthrough[k] = raw[k];
    }
  }
  return {
    digest,
    lane: asLane(raw.lane),
    platform: asPlatform(raw.platform),
    device_serial:
      typeof raw.device_serial === "string"
        ? raw.device_serial
        : typeof raw.serial === "string"
          ? raw.serial
          : undefined,
    actor: String(raw.actor ?? raw.operator ?? "agent"),
    result: asResult(raw.result, raw.ok, raw.action),
    detail: passthrough,
    created_at: created,
  };
}

function parseJsonl(file: string): Record<string, unknown>[] {
  if (!existsSync(file)) return [];
  const text = readFileSync(file, "utf8");
  const out: Record<string, unknown>[] = [];
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    try {
      out.push(JSON.parse(t) as Record<string, unknown>);
    } catch {
      /* skip corrupt lines */
    }
  }
  return out;
}

function listInstallEventsFromSqlite(
  projectRoot: string,
  opts?: { digest?: string; limit?: number },
): InstallEvent[] {
  try {
    const db = openRegistrySqlite(projectRoot);
    const limit = opts?.limit && opts.limit > 0 ? opts.limit : 200;
    const rows = (
      opts?.digest
        ? (db
            .prepare(
              `SELECT digest, lane, platform, device_serial, actor, result, detail_json, created_at
               FROM install_events WHERE digest = ? ORDER BY id DESC LIMIT ?`,
            )
            .all(opts.digest, limit) as Array<Record<string, unknown>>)
        : (db
            .prepare(
              `SELECT digest, lane, platform, device_serial, actor, result, detail_json, created_at
               FROM install_events ORDER BY id DESC LIMIT ?`,
            )
            .all(limit) as Array<Record<string, unknown>>)
    );
    return rows.map((r) =>
      normalizeInstallEvent({
        digest: r.digest,
        lane: r.lane,
        platform: r.platform,
        device_serial: r.device_serial,
        actor: r.actor,
        result: r.result,
        detail:
          typeof r.detail_json === "string"
            ? JSON.parse(r.detail_json)
            : {},
        created_at: r.created_at,
      }),
    );
  } catch {
    return [];
  }
}

export function listInstallEvents(
  projectRoot: string,
  opts?: { digest?: string; limit?: number },
): InstallEvent[] {
  if (useSqliteRegistry()) {
    const fromDb = listInstallEventsFromSqlite(projectRoot, opts);
    if (fromDb.length) return fromDb;
  }
  const rows = parseJsonl(installAuditPath(projectRoot));
  let events: InstallEvent[] = [];
  for (const row of rows) {
    try {
      events.push(normalizeInstallEvent(row));
    } catch {
      /* skip */
    }
  }
  if (opts?.digest) {
    events = events.filter((e) => e.digest === opts.digest);
  }
  events.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const limit = opts?.limit && opts.limit > 0 ? opts.limit : 200;
  return events.slice(0, limit);
}

function dualWriteInstallSqlite(projectRoot: string, event: InstallEvent): void {
  if (!useSqliteRegistry()) return;
  try {
    const db = openRegistrySqlite(projectRoot);
    db.prepare(
      `INSERT INTO install_events
        (digest, lane, platform, device_serial, actor, result, detail_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      event.digest,
      event.lane,
      event.platform,
      event.device_serial ?? null,
      event.actor,
      event.result,
      JSON.stringify(event.detail ?? {}),
      event.created_at,
    );
  } catch {
    /* best-effort; jsonl remains source of truth for Agent USB bypass */
  }
}

export function appendInstallEvent(
  projectRoot: string,
  raw: Record<string, unknown>,
): InstallEvent {
  const event = normalizeInstallEvent(raw);
  const file = installAuditPath(projectRoot);
  mkdirSync(path.dirname(file), { recursive: true });
  // Keep Agent-compatible jsonl (flat fields + ts) while serving normalized GET.
  const line = {
    ts: event.created_at,
    digest: event.digest,
    lane: event.lane,
    platform: event.platform,
    device_serial: event.device_serial,
    serial: event.device_serial,
    actor: event.actor,
    operator: event.actor,
    result: event.result,
    ok: event.result === "success",
    action:
      event.result === "dry_run"
        ? "dry-run"
        : event.result === "failure"
          ? "install"
          : "install",
    detail: event.detail,
    ...event.detail,
  };
  appendFileSync(file, `${JSON.stringify(line)}\n`);
  dualWriteInstallSqlite(projectRoot, event);
  return event;
}

export function listCpAuditEvents(
  projectRoot: string,
  opts?: { limit?: number },
): CpAuditQueryEvent[] {
  const file = auditLogPath(projectRoot);
  const rows = parseJsonl(file);
  const events: CpAuditQueryEvent[] = [];
  for (const row of rows) {
    if (typeof row.ts !== "string" || typeof row.path !== "string") continue;
    events.push({
      ts: row.ts,
      method: String(row.method ?? ""),
      path: row.path,
      actor: String(row.actor ?? ""),
      outcome:
        row.outcome === "denied" || row.outcome === "error" ? row.outcome : "ok",
      detail: typeof row.detail === "string" ? row.detail : undefined,
      tenant: typeof row.tenant === "string" ? row.tenant : undefined,
    });
  }
  events.sort((a, b) => (a.ts < b.ts ? 1 : -1));
  const limit = opts?.limit && opts.limit > 0 ? opts.limit : 200;
  return events.slice(0, limit);
}
