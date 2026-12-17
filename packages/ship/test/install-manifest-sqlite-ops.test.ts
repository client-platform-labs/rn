/**
 * #400 iOS plist + #401 SQLite migration 002 at open.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";

import {
  buildIosInstallPlist,
  installManifestFromCandidate,
  itmsServicesUrl,
} from "../dist/install-manifest.js";
import {
  appendInstallEvent,
  listInstallEvents,
} from "../dist/ops-events.js";
import {
  loadRegistrySqlite,
  openRegistrySqlite,
  REGISTRY_OPS_SCHEMA_VERSION,
  REGISTRY_SQLITE_FILE,
} from "../dist/registry-sqlite.js";
import { createControlPlane, type ControlPlaneHandle } from "../dist/serve.js";

describe("iOS install-manifest plist (#400)", () => {
  it("builds a software-package plist with escaped fields", () => {
    const xml = buildIosInstallPlist({
      digest: "abc",
      packageUrl: "https://cdn.example/app.ipa",
      title: "App <Beta>",
      bundleIdentifier: "com.example.app",
      bundleVersion: "1.2.3",
    });
    assert.match(xml, /software-package/);
    assert.match(xml, /com\.example\.app/);
    assert.match(xml, /App &lt;Beta&gt;/);
    assert.match(xml, /https:\/\/cdn\.example\/app\.ipa/);
  });

  it("exposes GET /v1/install-manifest/:digest.plist", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "plist-http-"));
    const { mkdirSync } = await import("node:fs");
    writeFileSync(path.join(root, "package.json"), "{}");
    mkdirSync(path.join(root, ".rn", "delivery"), { recursive: true });
    writeFileSync(
      path.join(root, ".rn", "delivery", "registry.json"),
      JSON.stringify({ staging: [], production: [], blocked: [] }),
    );

    const port = await new Promise<number>((resolve, reject) => {
      const probe = createServer();
      probe.once("error", reject);
      probe.listen(0, "127.0.0.1", () => {
        const addr = probe.address();
        const p = typeof addr === "object" && addr ? addr.port : 0;
        probe.close(() => resolve(p));
      });
    });

    const saved = process.env.RN_CP_TOKEN;
    delete process.env.RN_CP_TOKEN;
    let handle: ControlPlaneHandle | undefined;
    try {
      handle = createControlPlane({ cwd: root, port, host: "127.0.0.1" });
      await handle.listen();
      const digest = "deadbeef";
      const res = await fetch(
        `http://127.0.0.1:${port}/v1/install-manifest/${digest}.plist?bundle_id=com.acme.host`,
      );
      assert.equal(res.status, 200);
      const text = await res.text();
      assert.match(text, /com\.acme\.host/);
      assert.match(text, new RegExp(`/v1/blobs/${digest}`));
      assert.match(res.headers.get("x-rn-itms-services") || "", /itms-services/);
      const derived = installManifestFromCandidate(undefined, digest, "https://x", {
        bundle_id: "com.acme.host",
      });
      assert.equal(
        itmsServicesUrl("https://x/v1/install-manifest/deadbeef.plist").startsWith(
          "itms-services://",
        ),
        true,
      );
      assert.equal(derived.bundleIdentifier, "com.acme.host");
    } finally {
      await handle?.close();
      if (saved === undefined) delete process.env.RN_CP_TOKEN;
      else process.env.RN_CP_TOKEN = saved;
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("SQLite ops migration 002 (#401)", () => {
  it("creates install_events tables and bumps schemaVersion on open", () => {
    const root = mkdtempSync(path.join(tmpdir(), "sqlite-ops-"));
    writeFileSync(path.join(root, "package.json"), "{}");
    const prev = process.env.RN_CP_REGISTRY;
    process.env.RN_CP_REGISTRY = "sqlite";
    try {
      openRegistrySqlite(root);
      const dbPath = path.join(root, ".rn/delivery", REGISTRY_SQLITE_FILE);
      const db = new DatabaseSync(dbPath);
      const ver = db
        .prepare("SELECT value FROM registry_meta WHERE key = 'schemaVersion'")
        .get() as { value: string };
      assert.equal(ver.value, String(REGISTRY_OPS_SCHEMA_VERSION));
      const mig = db
        .prepare("SELECT name FROM schema_migrations WHERE version = 2")
        .get() as { name: string };
      assert.match(mig.name, /002_ops/);
      const tables = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('install_events','quality_signals','cp_audit_events')",
        )
        .all() as Array<{ name: string }>;
      assert.equal(tables.length, 3);
      db.close();

      appendInstallEvent(root, {
        digest: "aabb",
        result: "success",
        actor: "test",
        lane: "staging",
        platform: "android",
      });
      const listed = listInstallEvents(root, { digest: "aabb" });
      assert.equal(listed.length, 1);
      assert.equal(listed[0]?.actor, "test");

      const loaded = loadRegistrySqlite(root);
      assert.equal(Number(loaded.schemaVersion), REGISTRY_OPS_SCHEMA_VERSION);
    } finally {
      if (prev === undefined) delete process.env.RN_CP_REGISTRY;
      else process.env.RN_CP_REGISTRY = prev;
      rmSync(root, { recursive: true, force: true });
    }
  });
});
