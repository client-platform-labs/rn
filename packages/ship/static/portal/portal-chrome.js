/**
 * Shared portal chrome: Overview | Host | JS nav + Bearer token bar.
 * Ops console chrome for cp-serve static portal (Map E + ops MVP).
 */
(function (global) {
  const TOKEN_KEY = "rn_cp_token";

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function setToken(value) {
    const t = String(value || "").trim();
    try {
      if (t) {
        localStorage.setItem(TOKEN_KEY, t);
        sessionStorage.setItem(TOKEN_KEY, t);
      } else {
        localStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      /* ignore */
    }
  }

  /** Apply ?token= once, then strip from URL (no hardcoded secrets). */
  function absorbQueryToken() {
    try {
      const q = new URLSearchParams(global.location.search).get("token");
      if (q == null || q === "") return;
      setToken(q);
      const u = new URL(global.location.href);
      u.searchParams.delete("token");
      global.history.replaceState({}, "", u.pathname + u.search + u.hash);
    } catch {
      /* ignore */
    }
  }

  function currentPage() {
    const p = (global.location.pathname || "").replace(/\/+$/, "") || "/portal";
    if (p.endsWith("/host")) return "host";
    if (p.endsWith("/js")) return "js";
    if (p.endsWith("/shell-bundle-relation.html") || p.endsWith("/relation"))
      return "relation";
    if (p.endsWith("/overview") || p === "/portal" || p.endsWith("/portal"))
      return "overview";
    return "other";
  }

  function injectStyles() {
    if (document.getElementById("portal-chrome-style")) return;
    const style = document.createElement("style");
    style.id = "portal-chrome-style";
    style.textContent = `
      .pc-chrome { position: sticky; top: 0; z-index: 40; background: #0a0e12; border-bottom: 1px solid #263041; }
      .pc-nav { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; padding: 0.45rem 1rem; }
      .pc-brand { font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase; color: #8494a7; margin-right: 0.6rem; }
      .pc-nav a {
        color: #c8d4e0; text-decoration: none; font: 13px/1.3 ui-sans-serif, system-ui, sans-serif;
        padding: 0.3rem 0.65rem; border-radius: 4px; border: 1px solid transparent;
      }
      .pc-nav a:hover { border-color: #3a5a80; background: #141b24; }
      .pc-nav a.on { border-color: #4a8fd4; background: #1a2a3c; color: #fff; }
      .pc-auth {
        display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center;
        padding: 0.35rem 1rem 0.5rem; border-top: 1px solid #1c2530; font: 12px/1.3 ui-sans-serif, system-ui, sans-serif;
        color: #8494a7;
      }
      .pc-auth input {
        min-width: 12rem; background: #0e1319; border: 1px solid #263041; color: #e8eef5;
        border-radius: 4px; padding: 0.28rem 0.45rem; font: inherit;
      }
      .pc-auth button {
        appearance: none; border: 1px solid #263041; background: #1a2330; color: #e8eef5;
        padding: 0.28rem 0.55rem; border-radius: 4px; cursor: pointer; font: inherit;
      }
      .pc-auth button:hover { border-color: #4a8fd4; }
      .pc-auth .pc-hint { font-size: 0.72rem; opacity: 0.85; }
      .pc-auth .pc-status { font-family: ui-monospace, Menlo, monospace; font-size: 0.7rem; }
      .pc-auth .pc-status.ok { color: #3d9a6a; }
      .pc-auth .pc-status.warn { color: #c4a035; }
      .pc-auth .pc-status.bad { color: #c45c5c; }
    `;
    document.head.appendChild(style);
  }

  function mount() {
    absorbQueryToken();
    injectStyles();
    if (document.getElementById("portal-chrome")) return;

    const page = currentPage();
    const root = document.createElement("div");
    root.id = "portal-chrome";
    root.className = "pc-chrome";
    root.innerHTML = `
      <div class="pc-nav">
        <span class="pc-brand">CP 发布台</span>
        <a href="/portal/" data-page="overview" class="${page === "overview" ? "on" : ""}">总览</a>
        <a href="/portal/host" data-page="host" class="${page === "host" ? "on" : ""}">壳 Host</a>
        <a href="/portal/js" data-page="js" class="${page === "js" ? "on" : ""}">离线包 JS</a>
        <a href="/portal/shell-bundle-relation.html" data-page="relation" class="${page === "relation" ? "on" : ""}">壳↔包</a>
      </div>
      <div class="pc-auth">
        <label for="pc-token">Bearer</label>
        <input id="pc-token" type="password" autocomplete="off" placeholder="RN_CP_TOKEN（本地可空）" />
        <button type="button" id="pc-token-save">保存</button>
        <button type="button" id="pc-token-clear">清除</button>
        <span class="pc-status" id="pc-auth-status"></span>
        <span class="pc-hint">写入 localStorage；不硬编码密钥。CP 未开 token 时可留空。</span>
      </div>
    `;
    document.body.insertBefore(root, document.body.firstChild);

    const input = root.querySelector("#pc-token");
    const status = root.querySelector("#pc-auth-status");
    input.value = getToken();

    function paintStatus(msg, cls) {
      status.textContent = msg;
      status.className = "pc-status " + (cls || "");
    }

    root.querySelector("#pc-token-save").addEventListener("click", () => {
      setToken(input.value);
      paintStatus(getToken() ? "已保存" : "已清空", getToken() ? "ok" : "warn");
      global.dispatchEvent(new CustomEvent("portal-token-change"));
    });
    root.querySelector("#pc-token-clear").addEventListener("click", () => {
      input.value = "";
      setToken("");
      paintStatus("已清除", "warn");
      global.dispatchEvent(new CustomEvent("portal-token-change"));
    });

    if (getToken()) paintStatus("token 已载入", "ok");
    else paintStatus("无 token（公开读路由仍可用）", "warn");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  global.PortalChrome = { getToken, setToken, currentPage, mount };
})(window);
