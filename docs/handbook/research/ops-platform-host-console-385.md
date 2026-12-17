# 壳装包台 · 功能 / 数据 / 交互 / UI（#385 决议）

GitHub: [#385](https://github.com/client-platform-labs/rn/issues/385) · 父图 [#383](https://github.com/client-platform-labs/rn/issues/383)  
依据：[#384 缺口盘点](https://github.com/client-platform-labs/rn/issues/384) · 用户目标（规格+原型、三角色、分发+验证闭环、接口暴露、DDL 可企业自动化）  
专家默认拍板（2026-12-17）：不再逐项 HITL 确认细枝。

## 1. 拍板摘要

| 项 | 决定 |
|----|------|
| 壳闭环范围 | 分发+验证：列表→下载/扫码/Agent 真装→审计+quality；构建/签名/release **CLI/CI** |
| Promote | **UI 不提供壳运维一键晋级**；指引 CLI / 平台角色（对齐 roles-matrix） |
| 真装 | 规格目标 = USB Agent **且** 安装页+QR；实现可分期，合同不砍 |
| UI | 浅色企业控制台；单页列表+右侧操作抽屉；无演示假数据 |
| 持久化 | **扩展**现有 CP registry（禁止平行运维库） |
| Migration | 版本化 SQL：**sqlite/** + **postgres/** 成对；非 SQL 企业按逻辑模型自建 + 对齐 HTTP |
| 脚本位置 | `packages/ship/migrations/` |

## 2. 逻辑模型（引擎无关）

### 已有实体（001）

- `Candidate(lane, digest, metadata)` — 壳/JS 共用候选行  
- `Device(serial, record)` · `Blocked` · `Kill` · `Pause` · `Rollout` · `RegistryMeta`

### 新增实体（002）

- **InstallEvent** — digest, lane, platform, device_serial?, actor, result, detail, created_at  
- **QualitySignal** — business_module, update_id?, digest?, signal_type, severity, payload, source, created_at, cleared_at?  
- **CpAuditEvent** — action, actor?, digest?, business_module?, detail, created_at  
- **SchemaMigration** — version, name, applied_at  

制品二进制不入库；经 `GET /v1/artifacts/:digest`。

## 3. 可执行脚本

见：

- `packages/ship/migrations/sqlite/001_baseline_registry.sql`
- `packages/ship/migrations/sqlite/002_ops_install_audit_quality.sql`
- `packages/ship/migrations/postgres/001_baseline_registry.sql`
- `packages/ship/migrations/postgres/002_ops_install_audit_quality.sql`
- `packages/ship/migrations/README.md`

企业自动化：按方言顺序执行；`ON_ERROR_STOP` / sqlite 非零即失败。

## 4. 管理页功能（壳）· UI / CLI / Agent

| 功能 | 落点 |
|------|------|
| 预发/生产列表、筛选、搜索、详情 | UI |
| 下载、复制链接/adb | UI |
| 安装页 + QR（+ iOS itms 合同） | UI + 新 HTTP 合同（#388） |
| USB 真装并写 InstallEvent | Agent |
| 审计列表 | UI ← `GET /v1/install-audit`（#388） |
| Quality 只读 | UI ← quality HTTP（#388）；写入 Agent/CLI |
| build / sign / release | CLI/CI |
| promote 宿主 | CLI（UI 仅说明） |
| 商店提审 | 不做 |

## 5. 交互流

1. 总览 → 壳装包台  
2. 选环境/平台 → 选中候选  
3. 下载或打开安装页/QR；或本机 Agent 安装  
4. 成功/失败写入 `install_events`；可选 quality  
5. 预发稳定 → 交接离线包运维（非网页 build）

## 6. UI 信息架构（壳页）

- 顶栏：环境 · 平台 · 搜索 · 刷新时间  
- 主表：环境 | 平台 | 名称 | digest | 文件  
- 右抽屉：元数据 · 下载 · 装机命令 · 安装页入口 · 审计时间线  
- 空态：指向 `ship build` / `ship release`  
- 视觉：浅色控制台（非暗色 demo）

## 7. 拟暴露 HTTP（细节钉 #388）

- 已有：`GET /v1/candidates` · `GET /v1/artifacts/:digest`  
- 新增：`GET|POST /v1/install-audit` · 安装页路由 · quality list（与 JS 共用表）  
- 不新增：网页 build  

## 8. 非目标

平行运维库、万能单文件多引擎 DDL、网页黑盒 build、壳运维 UI promote、应用市场提审、宣称企业闭环完成。
