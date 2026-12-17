(function (global) {
  function authHeaders() {
    const t = global.PortalChrome ? PortalChrome.getToken() : "";
    const h = {};
    if (t) h.authorization = `Bearer ${t}`;
    return h;
  }
  async function fetchJson(path) {
    const res = await fetch(path, { headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = new Error(data.error || res.statusText || String(res.status));
      e.status = res.status;
      throw e;
    }
    return data;
  }
  async function soft(path) {
    try {
      return { ok: true, data: await fetchJson(path) };
    } catch (e) {
      return { ok: false, status: e.status || 0, error: String(e.message || e), data: null };
    }
  }
  function basename(p) {
    if (!p) return "artifact";
    const parts = String(p).split("/");
    return parts[parts.length - 1] || "artifact";
  }
  function mapHost(c, kind) {
    const file = basename(c.path);
    return {
      digest: c.digest,
      platform: c.platform || "android",
      lane: kind === "test" ? "staging" : "production",
      kind,
      label: c.release_id || c.update_id || file.replace(/\.(apk|ipa|aab)$/i, "") || c.digest.slice(0, 12),
      artifact: file,
      path: c.path,
      releaseId: c.release_id,
      fingerprint: (c.runtime_fingerprint_digest || "").slice(0, 16),
      blobUri: c.download_url || `/v1/artifacts/${encodeURIComponent(c.digest)}`,
    };
  }
  function mapJs(c, kind) {
    return {
      digest: c.digest,
      module: c.business_module || "module",
      channel: kind === "test" ? "staging" : "production",
      kind,
      label: c.update_id || c.release_id || c.digest.slice(0, 12),
      updateId: c.update_id,
      path: c.path,
      fingerprint: (c.runtime_fingerprint_digest || "").slice(0, 16),
      platform: c.platform || "android",
      blobUri: c.download_url || `/v1/artifacts/${encodeURIComponent(c.digest)}`,
    };
  }
  function rolloutPercent(r) {
    if (!r) return null;
    if (r.phase === "full") return 100;
    const steps = r.steps || [];
    const idx = typeof r.step_index === "number" ? r.step_index : -1;
    if (idx < 0 || !steps[idx]) return 0;
    return steps[idx].percent;
  }
  async function fetchHostCandidates() {
    const [st, pr] = await Promise.all([
      fetchJson("/v1/candidates?lane=staging"),
      fetchJson("/v1/candidates?lane=production"),
    ]);
    return [
      ...(st.candidates || []).map((c) => mapHost(c, "test")),
      ...(pr.candidates || []).map((c) => mapHost(c, "production")),
    ];
  }
  async function fetchJsBundles(moduleId) {
    const q = moduleId ? `&module=${encodeURIComponent(moduleId)}` : "";
    const [st, pr] = await Promise.all([
      fetchJson(`/v1/js-updates?lane=staging${q}`),
      fetchJson(`/v1/js-updates?lane=production${q}`),
    ]);
    return [
      ...(st.candidates || []).map((c) => mapJs(c, "test")),
      ...(pr.candidates || []).map((c) => mapJs(c, "production")),
    ];
  }
  async function fetchOverviewSnapshot() {
    const [health, ready, service, hSt, hPr, jSt, jPr, rollouts, devices, audit, quality] =
      await Promise.all([
        soft("/health"),
        soft("/ready"),
        soft("/v1/service"),
        soft("/v1/candidates?lane=staging"),
        soft("/v1/candidates?lane=production"),
        soft("/v1/js-updates?lane=staging"),
        soft("/v1/js-updates?lane=production"),
        soft("/v1/rollouts"),
        soft("/v1/devices"),
        soft("/v1/install-audit"),
        soft("/v1/quality-signals"),
      ]);
    const jsAll = [...(jSt.data?.candidates || []), ...(jPr.data?.candidates || [])];
    const modules = [...new Set(jsAll.map((c) => c.business_module).filter(Boolean))].sort();
    const rolloutList = (rollouts.data?.rollouts || []).map((r) => ({
      ...r,
      percent: rolloutPercent(r),
    }));
    return {
      health,
      ready,
      service,
      lanes: {
        staging: {
          hosts: hSt.data?.candidates?.length || 0,
          js: jSt.data?.candidates?.length || 0,
          ok: hSt.ok && jSt.ok,
        },
        production: {
          hosts: hPr.data?.candidates?.length || 0,
          js: jPr.data?.candidates?.length || 0,
          ok: hPr.ok && jPr.ok,
        },
      },
      modules,
      rollouts: rolloutList,
      deviceCount: Object.keys(devices.data?.devices || {}).length,
      installAuditOk: audit.ok,
      installAuditCount: (audit.data?.events || audit.data?.items || []).length,
      qualityOk: quality.ok,
      qualityCount: (quality.data?.signals || quality.data?.items || []).length,
      fetchedAt: new Date().toISOString(),
    };
  }
  async function fetchRollouts() {
    return soft("/v1/rollouts");
  }
  async function fetchInstallAudit() {
    return soft("/v1/install-audit");
  }
  async function fetchQualitySignals(moduleId) {
    const q = moduleId ? `?module=${encodeURIComponent(moduleId)}` : "";
    return soft(`/v1/quality-signals${q}`);
  }
  global.PortalLive = {
    fetchJson,
    soft,
    fetchHostCandidates,
    fetchJsBundles,
    fetchOverviewSnapshot,
    fetchRollouts,
    fetchInstallAudit,
    fetchQualitySignals,
    rolloutPercent,
  };
})(window);
