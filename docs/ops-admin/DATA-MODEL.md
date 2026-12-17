# 运维管理后台 · 数据模型与表设计

GitHub: [#410](https://github.com/client-platform-labs/rn/issues/410) · 父图 [#402](https://github.com/client-platform-labs/rn/issues/402)  
专家拍板：2026-12-17

## 0. 一句话

**Admin 不持有平行业务库。** 真相在 **Distribution CP registry**（默认 SQLite；企业可 Postgres 同构）。Admin 只经 HTTP 读写；本文件钉死逻辑实体、表、字段语义与 Admin 页面映射。

脚本权威位置：`packages/ship/migrations/{sqlite,postgres}/`（成对同号）。

---

## 1. 产品边界（与 #403 对齐）

| 层 | 存什么 | 不存什么 |
|----|--------|----------|
| **CP registry DB** | 候选、设备泳道、灰度、阻断、装机事件、质量信号、审计 | Admin 主题色、菜单定制、用户偏好 |
| **Admin 应用** | 无必选 DB；扩展配置用文件 / 环境变量 / 企业自建 IdP | 制品二进制、第二套候选表 |
| **制品存储** | blob 目录 / 对象存储；DB 只存 digest + metadata | — |

扩展（品牌、菜单、自建页）走 **配置/插件**，不进 v1 核心表（见 #404，后置）。

---

## 2. 逻辑模型（引擎无关）

```mermaid
erDiagram
  Candidate ||--o{ InstallEvent : "digest"
  Candidate ||--o{ Rollout : "digest"
  Candidate ||--o{ Blocked : "digest"
  BusinessModule ||--o{ QualitySignal : "business_module"
  BusinessModule ||--o{ Kill : "business_module"
  BusinessModule ||--o{ Pause : "business_module"
  Device ||--o{ InstallEvent : "device_serial"
  Candidate {
    string lane
    string digest PK
    json metadata
  }
  InstallEvent {
    int id PK
    string digest
    string lane
    string platform
    string result
    string actor
    datetime created_at
  }
  QualitySignal {
    int id PK
    string business_module
    string signal_type
    string severity
    datetime cleared_at
  }
  Rollout {
    string digest PK
    json state
  }
  CpAuditEvent {
    int id PK
    string action
    string actor
    datetime created_at
  }
```

`BusinessModule` 非独立表：从 `candidates.metadata_json.business_module` / `quality_signals` / `kills` / `pauses` 派生。

---

## 3. 表清单与版本

| Ver | 表 | 用途 | Admin 主消费页 |
|-----|----|------|----------------|
| **001** | `registry_meta` | schemaVersion 等 | 总览「数据就绪」 |
| **001** | `candidates` | 壳 APK/IPA + JS 离线包候选 | 壳台列表 · 离线包台列表 |
| **001** | `devices` | 设备泳道 | 总览计数 ·（二期设备页） |
| **001** | `blocked` | 拉黑候选 | 离线包台 / 回滚向导 |
| **001** | `kills` | 模块 kill | 离线包台紧急控制 |
| **001** | `pauses` | 模块暂停 | 离线包台 |
| **001** | `rollouts` | 灰度状态机 | 离线包台右侧 · 总览 |
| **002** | `schema_migrations` | 迁移审计 | 平台运维排查 |
| **002** | `install_events` | 装机审计 | 壳台审计抽屉 |
| **002** | `quality_signals` | 质量信号 | 离线包台 · promote 门 |
| **002** | `cp_audit_events` | CP 写操作审计 | 总览 / 平台审计 |

**v1 不新增表。** 下列明确 **Out**：

- `admin_users` / `admin_roles`（三角色 = 令牌 + 视图；RBAC 另图）  
- `admin_preferences`（浏览器 localStorage 即可）  
- `tenants`（L1 单租户；多租户另册）  
- 平行 `ops_*` 业务库  

---

## 4. 字段合同（运维语义）

### 4.1 `candidates`（001）

| 列 | 类型 | 语义 |
|----|------|------|
| `lane` | TEXT | `staging` \| `production` \| `gray` |
| `digest` | TEXT | 制品摘要；晋级/下载主键 |
| `metadata_json` | TEXT | `CandidateMetadata`：platform、path、release_id、business_module、update_id、runtime_fingerprint… |

**壳 vs JS：** 同表；用 `metadata.artifact_kind` / `business_module` 区分。Admin 列表过滤，不拆表。

### 4.2 `install_events`（002）

| 列 | 语义 |
|----|------|
| `digest` | 所装宿主 |
| `lane` / `platform` | 环境与平台 |
| `device_serial` | 可空 |
| `actor` | agent / 人工 |
| `result` | `success` \| `failure` \| `dry_run` |
| `detail_json` | adb 输出等 |
| `created_at` | ISO 时间 |

过渡：HTTP 亦可读写 `.rn/delivery/install-audit.jsonl`；**SQLite 开启时双写本表**，Admin 以 HTTP 为准。

### 4.3 `quality_signals`（002）

| 列 | 语义 |
|----|------|
| `business_module` | 模块 |
| `update_id` / `digest` | 可选关联 |
| `signal_type` | 对齐 core：`crash` / `e2e_fail` / … |
| `severity` | 默认 `error` |
| `cleared_at` | NULL = 未清除；promote 门看未清除 |

过渡：现网 CLI 仍写 `quality-signals.json`；表为目标持久化，HTTP 层统一对外。

### 4.4 `rollouts` / `blocked` / `kills` / `pauses` / `devices`

与现网 `registry-sqlite.ts` JSON 记录列一致：`record_json` / `metadata` 形态不变。Admin **禁止**本地伪造灰度 percent。

### 4.5 `cp_audit_events`（002）

| 列 | 语义 |
|----|------|
| `action` | 逻辑动作名（promote / install_audit / …） |
| `actor` | 角色或令牌主体 |
| `digest` / `business_module` | 可选 |
| `detail_json` | 补充 |

过渡：现网 `cp-audit.log` 行日志；表与 `GET /v1/audit` 对齐为目标。

---

## 5. 与 HTTP 映射（Admin 只认这些）

| 表 / 概念 | 读 | 写 |
|-----------|----|----|
| candidates（壳） | `GET /v1/candidates` | CLI release（无网页 build） |
| candidates（JS） | `GET /v1/js-updates` | promote/block → POST |
| blobs | `GET /v1/blobs/:digest` | — |
| install_events | `GET /v1/install-audit` | `POST /v1/install-audit` |
| quality_signals | `GET /v1/quality-signals` | POST · clear |
| rollouts | `GET /v1/rollouts` | `POST /v1/rollout/*` |
| kills/pauses | kills API · pause/resume | POST |
| cp_audit | `GET /v1/audit` | CP 写路由自动 |
| health | `/health` `/ready` `/v1/service` | — |
| iOS 安装 | `GET /v1/install-manifest/:digest.plist` | — |

---

## 6. 迁移与企业自动化

```bash
# SQLite
for f in packages/ship/migrations/sqlite/*.sql; do sqlite3 "$DB" < "$f"; done

# Postgres
for f in packages/ship/migrations/postgres/*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

- 成对同号；幂等 `IF NOT EXISTS`  
- 运行时：`RN_CP_REGISTRY=sqlite` 时 `openDb` 已应用 002  
- 非 SQL 企业：实现上表 **HTTP 行为** + 本节逻辑模型即可  

---

## 7. 验收（本票）

- [x] 无平行运维库；实体表列全  
- [x] Admin 页 ↔ 表 ↔ HTTP 三角映射可查  
- [x] v1 不新增表；扩展配置出核  
- [x] 与现有 001/002 脚本一致，无第三套 DDL  

---

## 8. 决议摘要

| 项 | 决定 |
|----|------|
| 库归属 | CP registry only |
| Admin 持久化 | 无必选 DB |
| 壳/JS | 同 `candidates`，元数据区分 |
| 下一版表 | 仅当 HTTP 合同新增实体时开 003+ |
