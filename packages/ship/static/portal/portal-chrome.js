/**
 * Shared portal chrome: light nav + role view + optional access token (#387).
 */
(function (global) {
  const TOKEN_KEY = "rn_cp_token";
  const ROLE_KEY = "rn_cp_role_view";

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

  function getRoleView() {
    try {
      return localStorage.getItem(ROLE_KEY) || "platform";
    } catch {
      return "platform";
    }
  }

  function setRoleView(role) {
    const r = ["platform", "host", "js"].includes(role) ? role : "platform";
    try {
      localStorage.setItem(ROLE_KEY, r);
    } catch {
      /* ignore */
    }
    return r;
  }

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
    if (p.includes("/install/") || p.endsWith("/host") || p.endsWith("/host-lab")) return "host";
    if (p.endsWith("/js") || p.endsWith("/js-lab")) return "js";
    if (p.endsWith("/shell-bundle-relation.html") || p.endsWith("/relation")) return "relation";
    if (p.endsWith("/overview") || p === "/portal" || p.endsWith("/portal")) return "overview";
    return "other";
  }

  function injectStyles() {
    if (document.getElementById("portal-chrome-style")) return;
    const style = document.createElement("style");
    style.id = "portal-chrome-style";
    style.textContent = `
      .pc-chrome {
        position: sticky; top: 0; z-index: 40;
        background: #ffffff;
        border-bottom: 1px solid #d8dee6;
        box-shadow: 0 1px 2px rgba(16,24,40,.04);
        font: 13px/1.4 "IBM Plex Sans", "PingFang SC", sans-serif;
      }
      .pc-nav {
        display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center;
        padding: 0.55rem 1.25rem;
      }
      .pc-brand {
        font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase;
        color: #5c6b7a; margin-right: 0.75rem; font-weight: 600;
      }
      .pc-nav a {
        color: #1a2332; text-decoration: none;
        padding: 0.35rem 0.7rem; border-radius: 6px; border: 1px solid transparent;
      }
      .pc-nav a:hover { background: #f4f6f8; border-color: #d8dee6; }
      .pc-nav a.on {
        background: #e8f1fb; border-color: #9dc0e8; color: #1a5fb4; font-weight: 560;
      }
      .pc-auth {
        display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center;
        padding: 0.4rem 1.25rem 0.55rem;
        border-top: 1px solid #e8edf2;
        background: #fafbfc;
        color: #5c6b7a; font-size: 12px;
      }
      .pc-auth input, .pc-auth select {
        background: #fff; border: 1px solid #c5ced8; color: #1a2332;
        border-radius: 6px; padding: 0.32rem 0.5rem; font: inherit; min-height: 32px;
      }
      .pc-auth input { min-width: 12rem; }
      .pc-auth button {
        appearance: none; border: 1px solid #c5ced8; background: #fff; color: #1a2332;
        padding: 0.32rem 0.65rem; border-radius: 6px; cursor: pointer; font: inherit; min-height: 32px;
      }
      .pc-auth button:hover { border-color: #9aa8b8; background: #f8fafc; }
      .pc-auth .pc-hint { opacity: 0.9; }
      .pc-auth .pc-status { font-family: ui-monospace, Menlo, monospace; font-size: 11px; }
      .pc-auth .pc-status.ok { color: #0d7a45; }
      .pc-auth .pc-status.warn { color: #9a6b00; }
      .pc-auth .pc-status.bad { color: #b42318; }
    `;
    document.head.appendChild(style);
  }

  function mount() {
    absorbQueryToken();
    injectStyles();
    if (document.getElementById("portal-chrome")) return;

    const page = currentPage();
    const role = getRoleView();
    const root = document.createElement("div");
    root.id = "portal-chrome";
    root.className = "pc-chrome";
    root.innerHTML = `
      <div class="pc-nav">
        <span class="pc-brand">发布台</span>
        <a href="/portal/" data-page="overview" class="${page === "overview" ? "on" : ""}">总览</a>
        <a href="/portal/host" data-page="host" class="${page === "host" ? "on" : ""}">壳装包台</a>
        <a href="/portal/js" data-page="js" class="${page === "js" ? "on" : ""}">离线包发版台</a>
      </div>
      <div class="pc-auth">
        <label for="pc-role">角色视图</label>
        <select id="pc-role">
          <option value="platform">平台运维</option>
          <option value="host">壳运维</option>
          <option value="js">离线包运维</option>
        </select>
        <label for="pc-token">访问令牌</label>
        <input id="pc-token" type="password" autocomplete="off" placeholder="一般可留空；服务器要求时再填" />
        <button type="button" id="pc-token-save">保存</button>
        <button type="button" id="pc-token-clear">清除</button>
        <span class="pc-status" id="pc-auth-status"></span>
        <span class="pc-hint">视图仅隐藏无权限按钮；写操作仍受 Bearer 约束。</span>
      </div>
    `;
    document.body.insertBefore(root, document.body.firstChild);

    const roleSel = root.querySelector("#pc-role");
    const input = root.querySelector("#pc-token");
    const status = root.querySelector("#pc-auth-status");
    roleSel.value = role;
    input.value = getToken();

    function paintStatus(msg, cls) {
      status.textContent = msg;
      status.className = "pc-status " + (cls || "");
    }

    roleSel.addEventListener("change", () => {
      const next = setRoleView(roleSel.value);
      global.dispatchEvent(new CustomEvent("portal-role-change", { detail: next }));
    });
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

    if (getToken()) paintStatus("已保存令牌", "ok");
    else paintStatus("未填令牌", "warn");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  global.PortalChrome = { getToken, setToken, getRoleView, setRoleView, currentPage, mount };
})(window);
