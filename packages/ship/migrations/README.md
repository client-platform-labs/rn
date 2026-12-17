# CP registry migrations（运维发布平台 · 可自动化）

**权威：** 逻辑模型见 [`docs/handbook/research/ops-platform-host-console-385.md`](../../../docs/handbook/research/ops-platform-host-console-385.md)。  
**运行时默认：** SQLite（ADR-013）。Postgres 方言供企业自动化选用；非 SQL 引擎按同一逻辑模型自建存储，对外仍对齐 Distribution HTTP。

## 约定

| 项 | 规则 |
|----|------|
| 版本 | 文件名 `NNN_description.sql`；`registry_meta.schemaVersion` / `schema_migrations` 记录已应用版本 |
| 方言 | `sqlite/` 与 `postgres/` **成对同号** |
| 幂等 | 使用 `IF NOT EXISTS` / 可重复执行的 DDL；禁止依赖手工点选 |
| 自动化 | CI 或企业流水线：`sqlite3` / `psql -f` 按序执行；失败即非零退出 |
| 双写禁止 | 不平行新建「运维库」；只扩展 CP registry |

## 当前版本

| Ver | 内容 |
|-----|------|
| 001 | 基线：与现网 `registry-sqlite.ts` 对齐的核心表 |
| 002 | 运维闭环：`install_events`、`quality_signals`、`cp_audit_events`、`schema_migrations`（壳装包 + 离线包发版共用，见 #385/#386） |

## 示例（本地 SQLite）

```bash
DB="${RN_CP_PROJECT:-.}/.rn/delivery/registry.sqlite"
for f in packages/ship/migrations/sqlite/*.sql; do
  sqlite3 "$DB" < "$f"
done
```

Postgres：

```bash
for f in packages/ship/migrations/postgres/*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```
