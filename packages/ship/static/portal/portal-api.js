(function (global) {
  function token() {
    return global.PortalChrome ? PortalChrome.getToken() : "";
  }
  function headers() {
    const h = { "content-type": "application/json" };
    const t = token();
    if (t) h.authorization = `Bearer ${t}`;
    return h;
  }
  function formatError(msg) {
    const text = String(msg || "");
    const soak = /min_soak not met — (\d+)ms remaining on ([\w-]+)/i.exec(text);
    if (soak) return `灰度浸泡未到：${soak[2]} 还需约 ${Math.ceil(Number(soak[1]) / 1000)} 秒`;
    if (/401|unauthorized/i.test(text)) return "401：请填写与 RN_CP_TOKEN 一致的访问令牌";
    if (text.includes("attach SBOM")) return "晋级失败：需先 sign（SBOM 证据缺失）";
    return text;
  }
  async function post(path, body) {
    const res = await fetch(path, { method: "POST", headers: headers(), body: JSON.stringify(body ?? {}) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(formatError(data.error || res.statusText || String(res.status)));
    return data;
  }
  global.PortalApi = {
    formatError,
    promote: (digest) => post("/v1/promote", { digest }),
    block: (digest, reason) => post("/v1/block", { digest, reason }),
    rolloutStart: (o) =>
      post("/v1/rollout/start", {
        business_module: o.business_module,
        digest: o.digest,
        update_id: o.update_id,
        gate: o.gate || "js-standard",
        min_soak_ms: o.min_soak_ms || 5000,
      }),
    rolloutAdvance: (digest) => post("/v1/rollout/advance", { digest }),
    rolloutPause: (digest) => post("/v1/rollout/pause", { digest }),
    rolloutResume: (digest) => post("/v1/rollout/resume", { digest }),
    kill: (business_module, update_ids, reason) =>
      post("/v1/kill", { business_module, update_ids, reason }),
    pauseModule: (business_module, reason) => post("/v1/pause", { business_module, reason }),
    resumeModule: (business_module) => post("/v1/resume", { business_module }),
  };
})(window);
