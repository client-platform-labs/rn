/**
 * #394 — install-audit / quality-signals / audit HTTP against createControlPlane.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { createControlPlane, type ControlPlaneHandle } from "../dist/serve.js";

const CP_ENV_KEYS = [
  "RN_CP_TOKEN",
  "RN_CP_TENANTS",
  "RN_CP_ROLE",
  "RN_CP_REGISTRY",
  "RN_CP_DISABLE_CONSOLE",
];

function makeProject(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "ops-http-"));
  writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "ops-http" }));
  mkdirSync(path.join(root, ".rn", "delivery"), { recursive: true });
  writeFileSync(
    path.join(root, ".rn", "delivery", "registry.json"),
    JSON.stringify({ staging: [], production: [], blocked: [] }),
  );
  return root;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const addr = probe.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

async function startCp(
  root: string,
  env: Record<string, string>,
): Promise<ControlPlaneHandle> {
  const saved = new Map<string, string | undefined>();
  for (const k of CP_ENV_KEYS) {
    saved.set(k, process.env[k]);
    delete process.env[k];
  }
  for (const [k, v] of Object.entries(env)) process.env[k] = v;
  const port = await freePort();
  const handle = createControlPlane({ cwd: root, port, host: "127.0.0.1" });
  await handle.listen();
  for (const [k, v] of saved) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return handle;
}

async function call(
  handle: ControlPlaneHandle,
  pathname: string,
  init?: RequestInit,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`http://127.0.0.1:${handle.port}${pathname}`, init);
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

describe("ops install-audit / quality-signals / audit HTTP (#394)", () => {
  it("POST+GET install-audit round-trips Agent-shaped events", async () => {
    const root = makeProject();
    let handle: ControlPlaneHandle | undefined;
    try {
      handle = await startCp(root, {
        RN_CP_TOKEN: "ops-secret",
        RN_CP_ROLE: "admin",
      });
      const post = await call(handle, "/v1/install-audit", {
        method: "POST",
        headers: {
          authorization: "Bearer ops-secret",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          digest: "abc123",
          action: "install",
          ok: true,
          operator: "tester",
          serial: "emulator-5554",
          lane: "staging",
          platform: "android",
        }),
      });
      assert.equal(post.status, 200);
      assert.equal((post.body.event as { result: string }).result, "success");

      const get = await call(handle, "/v1/install-audit?digest=abc123");
      assert.equal(get.status, 200);
      const events = get.body.events as Array<{ digest: string; actor: string }>;
      assert.equal(events.length, 1);
      assert.equal(events[0].digest, "abc123");
      assert.equal(events[0].actor, "tester");
    } finally {
      await handle?.close();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("quality-signals record / list / clear", async () => {
    const root = makeProject();
    let handle: ControlPlaneHandle | undefined;
    try {
      handle = await startCp(root, {
        RN_CP_TOKEN: "ops-secret",
        RN_CP_ROLE: "admin",
      });
      const auth = {
        authorization: "Bearer ops-secret",
        "content-type": "application/json",
      };
      const post = await call(handle, "/v1/quality-signals", {
        method: "POST",
        headers: auth,
        body: JSON.stringify({
          business_module: "home",
          update_id: "home-1",
          kind: "e2e_fail",
          detail: "smoke",
        }),
      });
      assert.equal(post.status, 200);

      const list = await call(handle, "/v1/quality-signals?module=home");
      assert.equal(list.status, 200);
      assert.equal((list.body.signals as unknown[]).length, 1);

      const clear = await call(handle, "/v1/quality-signals/clear", {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ module: "home" }),
      });
      assert.equal(clear.status, 200);
      assert.equal(clear.body.cleared, 1);

      const empty = await call(handle, "/v1/quality-signals");
      assert.equal((empty.body.signals as unknown[]).length, 0);
    } finally {
      await handle?.close();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("GET /v1/audit returns write-route trail", async () => {
    const root = makeProject();
    let handle: ControlPlaneHandle | undefined;
    try {
      handle = await startCp(root, {
        RN_CP_TOKEN: "ops-secret",
        RN_CP_ROLE: "admin",
      });
      await call(handle, "/v1/install-audit", {
        method: "POST",
        headers: {
          authorization: "Bearer ops-secret",
          "content-type": "application/json",
        },
        body: JSON.stringify({ digest: "d1", result: "dry_run" }),
      });
      const audit = await call(handle, "/v1/audit?limit=10");
      assert.equal(audit.status, 200);
      const events = audit.body.events as Array<{ path: string; outcome: string }>;
      assert.ok(events.some((e) => e.path === "/v1/install-audit" && e.outcome === "ok"));
    } finally {
      await handle?.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
