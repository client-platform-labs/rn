(function () {
  const page = document.body.dataset.page || "overview";
  const role = localStorage.getItem("ops_admin_role") || "platform";
  const root = document.createElement("div");
  root.className = "top";
  root.innerHTML = `
    <div class="banner">设计原型 · 列表为示意数据 · 合同见 docs/ops-admin/UI-IA.md · 非 ship/static/portal 产品落点</div>
    <div class="nav">
      <span class="brand">发布台 Admin</span>
      <a href="index.html" class="${page === "overview" ? "on" : ""}">总览</a>
      <a href="host.html" class="${page === "host" ? "on" : ""}">壳装包</a>
      <a href="js.html" class="${page === "js" ? "on" : ""}">离线包发版</a>
    </div>
    <div class="auth">
      <label>角色视图</label>
      <select id="role">
        <option value="platform">平台运维</option>
        <option value="host">壳运维</option>
        <option value="js">离线包运维</option>
      </select>
      <label>访问令牌</label>
      <input type="password" placeholder="示意：一般可留空" disabled />
      <span class="hint">v1 = 令牌 + 视图藏按钮（非服务端 RBAC）</span>
    </div>`;
  document.body.prepend(root);
  const sel = root.querySelector("#role");
  sel.value = role;
  sel.onchange = () => {
    localStorage.setItem("ops_admin_role", sel.value);
    document.dispatchEvent(new CustomEvent("ops-role", { detail: sel.value }));
  };
  window.OpsAdminRole = () => localStorage.getItem("ops_admin_role") || "platform";
})();
