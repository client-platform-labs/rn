# CP 发布部署门户（本地 ops console）

静态页由 `ship cp-serve` 托管，**不是**独立 SaaS。扩展 Map E 装包台 / JS 发版台，补上运维总览。

## 本地一键

在含 `.rn/delivery` 的应用仓 cwd（或任意可写项目根）下：

```bash
# 仓库根示例；把路径换成你的 rn checkout
node packages/ship/bin/ship.mjs cp-serve --port 4040 --host 127.0.0.1
```

浏览器打开：

| URL | 角色 | 内容 |
|-----|------|------|
| http://127.0.0.1:4040/portal/ | 平台运维 | 总览：health / ready / service / lane / rollouts |
| http://127.0.0.1:4040/portal/host | 壳运维 | 宿主候选、装测、promote（已有 API） |
| http://127.0.0.1:4040/portal/js | 离线包运维 | JS 候选、灰度、promote / kill |
| http://127.0.0.1:4040/portal/shell-bundle-relation.html | 共同 | 壳↔包关系图 |

可选：`RN_CP_TOKEN=dev` 启鉴权时，顶栏 Bearer 填同一值（存 localStorage），或 `?token=…` 一次写入。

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
| `host-distribution.html` | 壳装包台 |
| `js-offline-publish.html` | JS 发版台 |
| `shell-bundle-relation.html` | 关系图 |
| `portal-chrome.js` | 导航 + Bearer |
| `portal-live.js` | 只读 API 水合 |
| `portal-api.js` | mutate 封装 |
