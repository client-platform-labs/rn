# CP / 装包 / OTA 已有能力相对运维闭环的缺口

GitHub: [#384](https://github.com/client-platform-labs/rn/issues/384) · 父图 [#383](https://github.com/client-platform-labs/rn/issues/383)  
调研日：2026-12-17  
分支：`research/ops-cp-gap-384`

## Question

相对「工业级壳分发+验证闭环」与「离线包发布/灰度/回滚/质量门闭环」，`ship cp-serve`、registry、portal、`distribution-console-agent`、handbook 里**已经具备**哪些读/写能力？缺口按三类列出，供后续 grilling [#385](https://github.com/client-platform-labs/rn/issues/385) / [#386](https://github.com/client-platform-labs/rn/issues/386) / [#388](https://github.com/client-platform-labs/rn/issues/388) 使用。

## Classification

| 代号 | 含义 |
|------|------|
| **(1) 已有可用** | 代码里有真实读/写面，运维可用 curl / CLI / agent 按 handbook 跑通（本地或内网 lab） |
| **(2) 已有但不适合运维** | 有实现或投影，但依赖本地文件、演示 UI、薄鉴权、无查询 API，或手册写了而产品面不可操作 |
| **(3) 缺失 — 须规格化接口** | 闭环需要，但当前无稳定 HTTP/CLI 合同可交给运维台或企业自建门户消费 |

**不做的宣称：** 本笔记不关闭 [#319](https://github.com/client-platform-labs/rn/issues/319) / [#370](https://github.com/client-platform-labs/rn/issues/370) / [#372](https://github.com/client-platform-labs/rn/issues/372)，不宣称企业闭环完成（见 [`docs/agents/enterprise-promotion-gates.md`](../../agents/enterprise-promotion-gates.md) L5 对外宣称条）。

## Primary sources

| 面 | 路径 |
|----|------|
| CP HTTP | `packages/ship/src/serve.ts` · `cp-auth.ts` · `candidate-store.ts` · `promote.ts` · `quality-gate.ts` · `quality-signals.ts` |
| Registry / 制品 | `registry-backend.ts` · `artifact-store.ts` · `.rn/delivery`（运行时） |
| Portal | `packages/ship/static/portal/`（`origin/main`：`host-distribution.html` · `js-offline-publish.html` · `portal-api.js` · `portal-live.js`）；`feat/portal-ops-console` 另有 `overview.html` · `host-ops.html` · `portal-chrome.js` · `README.md`（未合入本调研基线） |
| Agent | `scripts/distribution-console-agent.mjs` |
| Handbook | `docs/handbook/operations/{roles-matrix,backend-services,ota}.md`（`portal-ops.md` 仅在 portal 增强分支） |
| Map E 研究 | `wayfinding-map-e/research/E-R1-js-ota-stack.md` · `E-R2-host-distribution.md` · `E-R3-distribution-layering-industry.md` |
| 晋级门 | `docs/agents/enterprise-promotion-gates.md` |

---

## 1. 壳闭环（分发 + 验证）

目标能力（E-R2 / 图 #383）：registry 可见 → 下载 / 扫码 / Agent 真装 → 审计 + quality signal；构建/签名默认 CLI。

| 能力 | 分类 | 已有面（cite） | 运维缺口 |
|------|------|----------------|----------|
| **List** 可装宿主候选 | **(1)** | `GET /v1/candidates?lane=`（`serve.ts`）；registry staging/production；agent `listInstallableCandidates`；portal-live / host 页读同一 API | 可用 |
| **Download** 按 digest | **(1)** | `GET /v1/artifacts/:digest` + `download_url` 字段（`serve.ts` · `artifact-store.ts`） | 可用；HTTPS/CDN 部署切片属规格，非缺端点 |
| **QR / 安装页** | **(3)** | 无独立安装页/QR/itms-services 端点。`host-distribution.html` 仅有**演示** `.qr` 块与本地 state，不生成可扫装的 URL/plist | 须规格化：安装页 URL + QR +（iOS）`itms-services`/manifest（E-R2 §v1 #2/#4） |
| **Agent 真装** | **(2)** | `scripts/distribution-console-agent.mjs`：读**本地** registry → `adb install -r`；`--dry-run` / `--record-signal` | 非 HTTP Agent 协议；仅 Android USB；不经 `/v1/candidates` 远程拉包；PoC 非产品 CLI |
| **Audit（装机）** | **(2)** | Agent 追加 `.rn/delivery/install-audit.jsonl`；CP 写路由另写 `.rn/distribution-lab/logs/cp-audit.log`（`appendAudit`，`serve.ts`） | **无** `GET` 审计 API；装机审计与 CP 写审计分离；portal「审计」视图为演示内存数组 |
| **Signal（装机质量）** | **(2)** | Agent `--record-signal` → `ship signal record`（CLI · `quality-signals.ts` → `.rn/delivery/quality-signals.json`） | **无** HTTP signal 读写；portal 无装机 signal 入口 |
| **Promote（宿主候选）** | **(1)** API / **(2)** 产品面 | `POST /v1/promote`（走 `runPromote` + quality/SBOM/governance/dependency 门，`promote.ts`）；`portal-api.js` 可调 | API 可用；`origin/main` 宿主 portal 偏演示；构建/签名仍 CLI（符合 #383，非缺口） |

**壳闭环一句：** 列表+下载+CLI/agent 真装可在 lab 跑通（(1)/(2)）；**扫码安装页、远程 Agent 协议、可查询装机审计、signal HTTP** 仍是 (3) 或必须升格的 (2)。

---

## 2. JS / 离线包闭环（发布 / 灰度 / 回滚 / 质量门）

目标能力（E-R1 / handbook OTA）：list → check → promote → rollout → pause/kill → quality gate；回滚 = block + re-promote（无独立 rollback 服务，`backend-services.md`）。

| 能力 | 分类 | 已有面（cite） | 运维缺口 |
|------|------|----------------|----------|
| **List** | **(1)** | `GET /v1/js-updates?lane=&module=`；`GET /v1/registry*` | 可用 |
| **Check（设备）** | **(1)** | `GET /v1/js-updates/check?lane=&module=&platform=&device=` → manifest / 204 / `sidecar_missing`（`serve.ts` · `gray-bucket.ts` · `device-manifest.ts`） | 可用；灰度分桶依赖 `device` 查询参数 |
| **Promote** | **(1)** | `POST /v1/promote`；CLI `ship promote`；门禁 `assertQualityAllowsPromote`（`quality-gate.ts`） | 可用；打包/签名仍 CLI |
| **Rollout** | **(1)** | `GET /v1/rollouts`；`POST /v1/rollout/{start,advance,pause,resume,tick,slo-breach}`；`POST /v1/sli`（可 `tick:true`） | API 运维可用；portal 灰度 UI **混有本地模拟 percent**（`js-offline-publish.html`），真实步进靠 `PortalApi.rollout*` |
| **Pause / Kill** | **(1)** | `POST /v1/pause` · `/v1/resume` · `/v1/kill`；`GET /v1/kills` | 可用 |
| **Quality** | **(2)** | promote 路径强制读 `quality-signals.json`；`ship signal record\|list\|clear`；handbook `roles-matrix.md` / `ota.md` 写明 e2e_fail 挡 promote | **无** `/v1/quality-signals*`；运维台无法只靠 HTTP 看/消信号；JS portal 无 signal 面板 |
| **Rollback** | **(2)** | 合同 = `POST /v1/block` + 再 promote 上一良好 digest（`ota.md` · `backend-services.md`「无独立 rollback 服务」） | 语义存在但**无**一等 `rollback` 资源；是否升格接口留给 #386/#388 |

**JS 闭环一句：** 列车控制面 API（list/check/promote/rollout/kill/pause/sli）为 **(1)**；质量信号与回滚体验为 **(2)**；若规格要求「运维台 HTTP 一等公民」，quality/rollback/query 需进 **(3)** 清单。

---

## 3. 平台运维面

| 能力 | 分类 | 已有面（cite） | 运维缺口 |
|------|------|----------------|----------|
| **Health** | **(1)** | `GET /health` → `service: control-plane` | 可用 |
| **Ready** | **(1)** | `GET /ready`（registry + artifacts 可写） | 可用 |
| **Service** | **(1)** | `GET /v1/service`（mode/storage/auth 形态） | 可用；Postgres 仅为未接线接缝（文内 note） |
| **Devices / lane** | **(1)** | `GET /v1/devices`；`GET\|PUT /v1/devices/:serial/lane` | 可用（薄灰切片） |
| **Metrics** | **(2)** | `GET /v1/metrics` 进程内 Prometheus 文本（`serve.ts` `CpMetrics`） | 无外部后端；handbook 标 `TODO(定义阈值)`（`backend-services.md`） |
| **Auth** | **(2)** | `cp-auth.ts`：`RN_CP_TOKEN` / `RN_CP_TENANTS` + `RN_CP_ROLE=admin\|viewer`；未配置则 mutate **开放**（本地 demo） | 非三角色 RBAC；viewer/admin 不够「壳/离线包/平台」产品角色 |
| **CRL / 吊销读** | **(1)** 读 / **(3)** 写状态机 | `GET /v1/crl` · `GET /v1/ota/revocations`；CLI revoke 进 CRL | handbook 写的 `POST /v1/keys/revoke` 等为 **TODO(实现)**（`index.md` / ota 吊销章），非现网接口 |
| **Dependency** | **(1)** | `GET\|PUT /v1/dependency-manifest` | 可用 |
| **CP audit 查询** | **(3)** | 仅本地 `cp-audit.log` append | 无 `GET /v1/audit` |

---

## 4. Portal / demo vs 产品

| 投影 | `origin/main` 事实 | 相对产品运维台 |
|------|-------------------|----------------|
| `/portal` · `/portal/host` | 托管 **`host-distribution.html`**（高保真演示：模拟 Agent serial、内存 audit、示意 QR） | **demo**；E-R2/E-R3：Console = 可替换客户端，不得当第二真相 |
| `/portal/js` | **`js-offline-publish.html`**：列表可接 `/v1/js-updates`；大量 check/用量为本地模拟；promote/rollout/kill 经 `portal-api.js` 打真实 mutate | **半真半演** |
| `/` · `/console` | `cp-console.html` Reference Console | 薄控制台，非三角色一体台 |
| `feat/portal-ops-console`（未合入本笔记基线） | `/portal/overview` · `/portal/host`→`host-ops.html`（下载+复制 adb+真实 promote）；`/portal/host-lab` 保留演示；handbook `portal-ops.md` | 更接近运维入口，**仍不**提供 QR API / audit GET / signal HTTP；构建仍 CLI |

**规格指令（喂 #387/#388）：** 现有 portal = **demo / reference 投影**；产品规格应宣告废弃「演示心智」，实现落点仍优先 `packages/ship/static/portal/`（#383 Notes），但能力以 **Distribution Service API** 为准（E-R3），UI 可整页替换。

---

## 5. 须规格化的缺失接口清单（喂 #388）

以下仅列**闭环需要且当前无稳定运维合同**的项（不发明实现细节；字段级合同留给 grilling）：

1. **Host install page + QR** — 给定 digest → 可扫/可开的安装 URL；Android 直链已有 `/v1/artifacts/:digest`，缺「页+QR」合同；iOS 缺 `itms-services` + manifest.plist（E-R2）。
2. **Host install-audit API** — 读（及可选写）装机审计；今日仅 `install-audit.jsonl` 文件。
3. **Agent 远程协议** — 列表/拉包/回报安装结果走 CP HTTP（或明确「仅 USB 旁路 + 本地 agent」为 v1 边界）；今日 agent 只读本地 registry。
4. **Quality signals HTTP** — list / record / clear（或等价），与 promote 门禁同一 store；今日仅 CLI + 文件。
5. **CP audit query** — 查询 `cp-audit.log` 等价事件流；今日仅落盘。
6. **Rollback 一等资源（可选升格）** — 若 #386 要求运维台「一键回滚」而非拼 `block`+`promote`，须显式接口；否则规格钉死组合拳即可（仍算合同，不是新服务进程）。
7. **密钥吊销写面（若进运维台）** — handbook 已标 TODO 的 revoke 状态机 API；读面 `/v1/crl` 已有。
8. **三角色鉴权合同** — 在「同一令牌 + 角色视图」vs 真实 RBAC 之间钉死（#383 Not yet）；今日仅 `admin|viewer` env。

**明确不缺（勿再当缺口开接口）：**  
`/v1/candidates` · `/v1/artifacts/:digest` · `/v1/js-updates*` · `/v1/promote` · `/v1/block` · `/v1/rollout/*` · `/v1/kill|pause|resume` · `/v1/sli` · `/health|/ready|/v1/service|/v1/metrics` · `/v1/devices*` · `/v1/dependency-manifest` · `/v1/crl`。

---

## 6. 对后续票的喂料

| 票 | 用本笔记哪一节 |
|----|----------------|
| **#385** 壳运维功能清单 / UI·CLI 边界 | §1 表 + §4 portal 行；QR/Agent/audit/signal 列为规格决策点 |
| **#386** 离线包运维功能清单 | §2 表；quality HTTP vs CLI、rollback 组合拳 vs 一等资源 |
| **#388** 暴露接口清单与 #319 边界 | §5 全表；#319 管证据/宣称，本图管运维面接口设计与暴露，互不关闭 |

---

## Out / 非结论

- 未宣称 GF/BF L5「企业闭环完成」。
- 未把 `registry-postgres.ts` 未接线接缝写成已具备 HA 存储。
- 未把 portal 演示 QR/Agent/audit 写成生产能力。
- 未新增任何 API；本文件仅为盘点。
