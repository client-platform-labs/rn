# 闭环暴露接口清单及与 #319 边界（#388 决议）

GitHub: [#388](https://github.com/client-platform-labs/rn/issues/388) · 父图 [#383](https://github.com/client-platform-labs/rn/issues/383)  
专家拍板：2026-12-17

## 1. 与 #319 的一句话边界

> **本图（#383）** 定义企业内部 **运维发布平台** 的产品面、数据迁移脚本与 **须暴露的 CP/运维 HTTP 合同**（含已有端点的运维语义）。  
> **[#319](https://github.com/client-platform-labs/rn/issues/319)** 拥有 **对外宣称「企业闭环完成」** 所需的真机/商店/HA **证据与执行**。  
> 本图按 L5 **能力**设计台子与接口，**不**代替 #319 做宣称，**不**关闭 #319/#370/#372，**不**做应用商店自动提审。

## 2. 已有可用 — 规格必须写明运维语义（勿再开新端点）

| 合同 | 运维语义 |
|------|----------|
| `GET /health` · `/ready` · `/v1/service` | 总览健康 |
| `GET /v1/candidates` · `/v1/artifacts/:digest` | 壳目录与下载 |
| `GET /v1/js-updates` · `/v1/js-updates/check` | JS 目录与设备 check |
| `POST /v1/promote` · `/v1/block` | 晋级 / 拉黑 |
| `GET /v1/rollouts` · `POST /v1/rollout/*` · `POST /v1/sli` | 灰度 |
| `POST /v1/kill` · `/v1/pause` · `/v1/resume` · `GET /v1/kills` | 紧急控制 |
| `GET\|PUT /v1/devices*` | 设备泳道 |
| `GET\|PUT /v1/dependency-manifest` | 依赖合同 |
| `GET /v1/crl` · `/v1/ota/revocations` | 吊销只读 |
| `GET /v1/metrics` | 薄可观测（告警阈值另册） |

## 3. 必须新增或升格（规格 + 后续实现图）

| 合同 | 方法 | 持久化 | 消费方 |
|------|------|--------|--------|
| 安装页 | `GET /portal/install/:digest` 或 `/v1/install-page/:digest` | 无；拼 artifacts URL | 壳台 QR |
| iOS manifest | `GET /v1/install-manifest/:digest.plist` | 无 | 壳台 / itms-services |
| 装机审计 | `GET /v1/install-audit` · `POST /v1/install-audit` | `install_events` | 壳台 / Agent |
| Quality | `GET /v1/quality-signals` · `POST` · clear | `quality_signals` | 离线包台 / promote 门 |
| CP 审计查询 | `GET /v1/audit` | `cp_audit_events` | 总览 / 平台 |
| Agent 协议（v1 可文档为 USB 旁路） | 规格附录：本地 agent 写 install-audit；远程拉包为二期 | — | 壳运维 |

**明确不升格为独立服务：** rollback（UI 向导组合 `block`+`promote`）。  
**写吊销状态机 API：** 列入规格附录 / 对齐 handbook TODO，**不**挡装包/发版台 MVP 原型。

## 4. 永留 CLI（不暴露为运维台主按钮）

`ship build` · `update` · `sign` · `release` · `validate` · 备份/DR · 密钥生成  

## 5. 鉴权合同（v1）

- 未设 `RN_CP_TOKEN`：读开放（lab）  
- 设 token：mutate 需 Bearer  
- 产品角色 = **视图**（#387）；服务端仍 admin/viewer 直至另图 RBAC  

## 6. 自动化与多引擎

DDL：`packages/ship/migrations/{sqlite,postgres}/*.sql`（#385）。  
企业非 SQL：实现 §2–§3 的 **HTTP 行为** + #385 逻辑模型即可，不强制同构表。
