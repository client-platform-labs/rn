# CP 发布部署门户（本地 ops console）

静态页由 `ship cp-serve` 托管，**不是**独立 SaaS。扩展 Map E 装包台 / JS 发版台，补上运维总览。

## 本地一键

在含 `.rn/delivery` 的应用仓 cwd（或任意可写项目根）下：

```bash
# 仓库根示例；把路径换成你的 rn checkout
node packages/ship/bin/ship.mjs cp-serve --port 4040 --host 127.0.0.1
```

浏览器打开：

| URL | 谁用 | 一句话 |
|-----|------|--------|
| http://127.0.0.1:4040/portal/ | 所有人先看 | 服务正不正常、预发/生产有多少包、下一步去哪 |
| http://127.0.0.1:4040/portal/host | 壳运维 | **开箱装包台**：真实候选 → 下载 / adb 命令 / 晋级 |
| http://127.0.0.1:4040/portal/host-lab | 研发演示 | Map E 高保真原型（含模拟数据，非日常入口） |
| http://127.0.0.1:4040/portal/js | 离线包运维 | 模块版本、灰度与晋级（忽略「演示」按钮） |
| http://127.0.0.1:4040/portal/shell-bundle-relation.html | 联调 | 壳与离线包依赖关系 |

可选：服务器设了 `RN_CP_TOKEN` 时，顶栏「访问令牌」填同一值；本地未开鉴权可留空。

## 信息架构

- **总览** — CP 健康、项目根、staging/production 候选计数、灰度只读
- **壳 Host** — `/v1/candidates`；构建/装机说明指向 `ship build` / `ship release --install`
- **离线包 JS** — `/v1/js-updates` + `/v1/rollouts`；UI 写操作仅调用已有 mutate 端点

## UI vs CLI

| 动作 | UI | CLI |
|------|----|-----|
| 看 health / lane / 候选 | ✅ | curl |
| promote / rollout / kill / pause | ✅（JS/Host，需 token） | `ship promote` 等 |
| 构建壳 / 签名 / update | ❌（复制命令） | `ship build` · `sign` · `update` |
| 备份 registry / 密钥 / DR | ❌ | 见 handbook ops |

## 不做（YAGNI）

多租户、审批流、商店提审、HarmonyOS、新数据库、新写 API、假生产数据冒充。

## 文件

| 文件 | 用途 |
|------|------|
| `overview.html` | 总览 |
| `host-ops.html` | 壳装包台（运维入口） |
| `host-distribution.html` | 壳演示原型（`/portal/host-lab`） |
| `js-offline-publish.html` | JS 发版台（仍偏原型） |
| `shell-bundle-relation.html` | 关系图 |
| `portal-chrome.js` | 导航 + Bearer |
| `portal-live.js` | 只读 API 水合 |
| `portal-api.js` | mutate 封装 |
