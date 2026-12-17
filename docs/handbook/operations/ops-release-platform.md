# 运维发布平台规格（壳 + 离线包 · 可交接）

GitHub 父图 [#383](https://github.com/client-platform-labs/rn/issues/383) · 汇总票 [#392](https://github.com/client-platform-labs/rn/issues/392)  
成文：2026-12-17 · 状态：**可交接**（规格 + 可评审原型；**非**宣称企业闭环完成）

> **一句话：** 企业内部运维发布平台 = 三角色一体台（总览 / 壳装包 / 离线包发版）+ 扩展现有 CP registry + 已暴露/须暴露的 Distribution HTTP 合同。实现落点 `packages/ship`（`cp-serve` + `static/portal/` + `migrations/`），**不**新顶层包、**不**给 `rn` CLI 加发布命令。

---

## 0. 读者与边界

| 读者 | 用途 |
|------|------|
| 壳 / 离线包 / 平台运维 | 知道自己在 UI 做什么、在 CLI 做什么 |
| 实现方 / 下一张执行图 | 按接口与数据模型接线；勿另起运维库 |
| 验收 / 合规 | 与 [#319](https://github.com/client-platform-labs/rn/issues/319) 分工：本规格定**产品面与合同**；#319 定**真机/商店/HA 证据与对外宣称** |

**本规格达成 ≠ L5「企业闭环完成」。** 宣称与商店证据仍属 #319；勿关闭 #319 / #370 / #372。

**原则红线（继承 handbook）：** 写路由走 `ship` / CP（ADR-008）；默认 SQLite registry（ADR-013）；设备验签 fail-closed（ADR-017）。

---

## 1. 架构

```text
                    ┌─────────────────────────────────────┐
  浏览器运维台      │  packages/ship/static/portal/         │
  （可替换客户端）  │  overview · host-ops · js-ops · install│
                    └──────────────┬──────────────────────┘
                                   │ HTTP (Bearer 可选)
                    ┌──────────────▼──────────────────────┐
                    │  ship cp-serve  (Control Plane)      │
                    │  /health /ready /v1/*  mutate        │
                    └──────┬─────────────────┬────────────┘
                           │                 │
              ┌────────────▼──────┐   ┌──────▼────────────┐
              │ registry (SQLite) │   │ artifact blobs    │
              │ + migrations 001+ │   │ .rn/delivery/...  │
              └───────────────────┘   └───────────────────┘
  CLI/CI: ship build|update|sign|release|promote|signal
  Agent: USB 真装 → POST install-audit（合同见 §5；v1 可旁路本地文件）
```

- **真相在 CP + registry**，门户是可替换 Console（E-R3）。
- **禁止**平行「运维库」；运维实体扩展 registry（migration 002）。
- Map E 演示页降级为 `/portal/host-lab` · `/portal/js-lab`，**非正式入口**。

### 1.1 原型资产（#389–#391）

| 路由 | 文件 | 角色 |
|------|------|------|
| `/portal/` · `/overview` | `overview.html` | 平台入口；健康、数量、灰度只读、交接条 |
| `/portal/host` | `host-ops.html` | 壳：列表 / 下载 / 装机命令 / 安装页；无 UI promote |
| `/portal/js` | `js-ops.html` | 离线包：promote / rollout / kill / 回滚向导 |
| `/portal/install/:digest` | `install.html` | 安装页骨架（QR 合同目标；当前直链） |
| 共享 | `portal-theme.css` · `portal-chrome.js` · `portal-live.js` · `portal-api.js` | 浅色主题、角色视图、软失败读接口 |

本地：`ship cp-serve` → `http://127.0.0.1:<port>/portal/`  
说明：[`packages/ship/static/portal/README.md`](../../../packages/ship/static/portal/README.md)

---

## 2. 三角色与信息架构

决议：[#387](https://github.com/client-platform-labs/rn/issues/387) · [`ops-platform-ia-387.md`](../research/ops-platform-ia-387.md)  
角色日常：[`roles-matrix.md`](./roles-matrix.md)

| 角色 | 主入口 | UI 主路径 | 仍走 CLI/CI |
|------|--------|-----------|-------------|
| **平台运维** | `/portal/` | health/ready、lane 数量、rollout 只读、CRL/吊销只读 | cp-serve 起停、备份/DR、密钥 |
| **壳运维** | `/portal/host` | 候选列表、下载、安装页/扫码、装机命令、审计意图 | `ship build` · `release`；宿主 promote |
| **离线包运维** | `/portal/js` | 模块候选、promote、rollout、pause/kill、回滚向导、quality 只读 | `ship update` · `sign` · `release` |

### 2.1 鉴权（v1 拍板）

- **同一 `RN_CP_TOKEN` + 角色视图**（顶栏切换）：隐藏无权限按钮；**非**服务端三角色 RBAC。
- 服务端仍 `admin|viewer` / Bearer；未设 token 时 lab 可读。
- 真实 RBAC → **Not yet / 另图**，不挡本规格与原型。

### 2.2 交接面

| 交接 | UI |
|------|----|
| 新宿主进预发 | 总览条 → 壳台 |
| 装测审计 / quality | 壳台审计；总览计数；离线包台晋级前看信号 |
| 可生产 JS / 灰度 | 离线包台 + 总览 rollouts |
| 制品 / 密钥 / 吊销 | 总览只读；写操作 CLI |

---

## 3. 壳装包闭环

决议：[#385](https://github.com/client-platform-labs/rn/issues/385) · [`ops-platform-host-console-385.md`](../research/ops-platform-host-console-385.md)

| 能力 | 落点 |
|------|------|
| 预发/生产列表、筛选、详情 | UI ← `GET /v1/candidates` |
| 下载 | UI ← `GET /v1/blobs/:digest` |
| 安装页 + QR（+ iOS itms） | UI + 合同 §5；原型已有安装页骨架 |
| USB 真装 + InstallEvent | Agent；写 `install_events` |
| 审计列表 | UI ← `GET /v1/install-audit`（接线前 soft-fail） |
| Quality 只读 | UI ← quality HTTP |
| build / sign / release / 宿主 promote | **CLI/CI only** |
| 商店提审 | **Out**（#319） |

**部署切片（安装页 / QR，专家拍板）：**

| 环境 | 约定 |
|------|------|
| Lab | 与 `cp-serve` 同 origin 的 HTTP；QR/链接 = `http://<host>:<port>/portal/install/<digest>` |
| 生产 / 内网正式 | **HTTPS** 反代到同一 CP；QR 编码**绝对 HTTPS** 安装页 URL |
| iOS | `itms-services` + plist **仅 HTTPS**；plist 合同 `GET /v1/install-manifest/:digest.plist` |
| CDN | 制品可走 CDN，安装页仍由 CP/门户签发 URL，digest 不变 |

---

## 4. 离线包发版闭环

决议：[#386](https://github.com/client-platform-labs/rn/issues/386) · [`ops-platform-js-console-386.md`](../research/ops-platform-js-console-386.md)

| 能力 | 落点 |
|------|------|
| 按 module 列 staging/production | UI ← `GET /v1/js-updates` |
| promote / block | UI ← `POST /v1/promote` · `/v1/block` |
| rollout start/advance/pause/resume | UI ← `POST /v1/rollout/*`；比例**只读** `GET /v1/rollouts` |
| kill / pause / resume module | UI |
| 回滚 | **向导** = `block` 当前 + `promote` 上一生产 digest（**不**新造 rollback 服务） |
| Quality list/clear | UI；写入 Agent/CLI/`ship signal` |
| update / sign / release | **永久 CLI/CI** |

禁止：本地模拟 percent / 用量冒充 CP；网页黑盒打包签名。

---

## 5. 接口面

决议：[#388](https://github.com/client-platform-labs/rn/issues/388) · [`ops-platform-interfaces-388.md`](../research/ops-platform-interfaces-388.md)  
缺口盘点：[#384](https://github.com/client-platform-labs/rn/issues/384) · [`ops-platform-cp-capability-gap.md`](../research/ops-platform-cp-capability-gap.md)

### 5.1 已有（运维语义钉死，勿再开端点）

`GET /health` · `/ready` · `/v1/service`  
`GET /v1/candidates` · `/v1/blobs/:digest`  
`GET /v1/js-updates` · `/v1/js-updates/check`  
`POST /v1/promote` · `/v1/block`  
`GET /v1/rollouts` · `POST /v1/rollout/*` · `POST /v1/sli`  
`POST /v1/kill` · `/v1/pause` · `/v1/resume`  
`GET|PUT /v1/devices*` · `/v1/dependency-manifest`  
`GET /v1/crl` · `/v1/ota/revocations` · `/v1/metrics`

### 5.2 必须新增或升格（实现图接线）

| 合同 | 方法 | 持久化 |
|------|------|--------|
| 安装页 | `GET /portal/install/:digest`（已有；iOS 链 plist / itms） | 无 |
| iOS manifest | `GET /v1/install-manifest/:digest.plist`（已接线 #400） | 无 |
| 装机审计 | `GET|POST /v1/install-audit` | v1：`.rn/delivery/install-audit.jsonl`（migration 002 表为目标） |
| Quality | `GET|POST /v1/quality-signals` · `POST /v1/quality-signals/clear` | v1：`quality-signals.json`（与 CLI `ship signal` 同 store） |
| CP 审计查询 | `GET /v1/audit` | v1：`cp-audit.log` |
| Agent | USB 旁路写 jsonl；可选 `RN_CP_URL` 双写 POST `/v1/install-audit`；远程拉包二期 | — |

**字段级 OpenAPI：** 不挡本规格；权威实现以 `packages/ship/src/serve.ts` + 上表为准；独立 OpenAPI 章列入**实现图**可选交付。

**永留 CLI：** `ship build` · `update` · `sign` · `release` · `validate` · 备份/DR · 密钥生成。

---

## 6. 数据与迁移

逻辑模型与脚本：[#385](https://github.com/client-platform-labs/rn/issues/385) · [`packages/ship/migrations/README.md`](../../../packages/ship/migrations/README.md)

| Ver | 内容 |
|-----|------|
| 001 | 基线 registry（Candidate / Device / Blocked / Kill / Pause / Rollout / …） |
| 002 | `install_events` · `quality_signals` · `cp_audit_events` · `schema_migrations` |

- 方言：**sqlite/** 与 **postgres/** 成对同号；企业非 SQL 按逻辑模型自建，对外对齐 HTTP。
- 运行时默认 SQLite（ADR-013）；Postgres 供企业自动化选用，**不**表示本仓已切换生产 PG。

---

## 7. UI / CLI 边界速查

| 动作 | UI | CLI/Agent |
|------|----|-----------|
| 看健康 / lane 数量 / 灰度 | ✓ | curl |
| 下载壳 / 安装页 | ✓ | curl blobs |
| USB 真装 | 指引 | Agent |
| 宿主 promote | 说明 only | ✓ |
| JS promote / rollout / kill | ✓ | ✓ |
| update / sign / build | ✗ | ✓ |
| 商店提审 | ✗ | ✗（#319 手工路径） |

视觉：浅色企业控制台（白底、灰分区、蓝主色）；废弃暗色 demo 主路径。

---

## 8. 与 #319 的边界

| | 本图 #383 / 本规格 | #319 |
|--|-------------------|------|
| 拥有 | 运维产品面、原型、migration、须暴露的 HTTP 合同 | 对外宣称「企业闭环完成」所需证据与执行 |
| 不做 | 商店自动提审、抢宣称、关 #319 子票 | 不代替本规格定 UI/CLI 边界 |

---

## 9. Out of scope

- Android / iOS **应用商店自动提审**与上架  
- 多租户 SaaS、审批流引擎、HarmonyOS  
- 网页内一键 `ship build` 黑盒构建  
- 独立 rollback 微服务  
- 平行运维库 / 单文件多引擎万能 DDL  
- 对外宣称企业闭环完成；关闭 #319 / #370 / #372  
- 服务端三角色 RBAC（另图）

---

## 10. 验收清单（本图 Destination）

- [x] 壳 / 离线包 / 总览功能与 UI·CLI 边界已决议（#385–#387）  
- [x] 接口面与 #319 边界已决议（#388）；缺口已盘点（#384）  
- [x] sqlite+postgres 成对 migration 可自动化（#385）  
- [x] 浅色可评审原型：总览 / 壳台 / 离线包台（#389–#391）  
- [x] 本规格可交接（#392）  
- [x] **实现图 #394**：install-audit / quality-signals / audit HTTP · Agent `RN_CP_URL` 双写 · iOS plist (#400) · SQLite migration 002 运行时应用 (#401)  
- [ ] 可选 OpenAPI 章 — 不挡交付；另开或列入后续执行图

---

## 11. 决策索引

| 票 | 资产 |
|----|------|
| #384 | [`ops-platform-cp-capability-gap.md`](../research/ops-platform-cp-capability-gap.md) |
| #385 | [`ops-platform-host-console-385.md`](../research/ops-platform-host-console-385.md) · `packages/ship/migrations/` |
| #386 | [`ops-platform-js-console-386.md`](../research/ops-platform-js-console-386.md) |
| #387 | [`ops-platform-ia-387.md`](../research/ops-platform-ia-387.md) |
| #388 | [`ops-platform-interfaces-388.md`](../research/ops-platform-interfaces-388.md) |
| #389–#391 | `packages/ship/static/portal/` · 分支 `feat/ops-portal-prototypes-389` |
| #392 | **本文** |
