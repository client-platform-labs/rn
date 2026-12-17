# 离线包发版台 · 功能 / 数据 / 交互 / UI（#386 决议）

GitHub: [#386](https://github.com/client-platform-labs/rn/issues/386) · 父图 [#383](https://github.com/client-platform-labs/rn/issues/383)  
依据：[#384](https://github.com/client-platform-labs/rn/issues/384) · [#385](https://github.com/client-platform-labs/rn/issues/385) · roles-matrix · E-R1  
专家拍板：2026-12-17

## 1. 拍板摘要

| 项 | 决定 |
|----|------|
| 主用户 | 离线包运维 |
| 闭环 | staging 候选可见 →（质量门）promote → rollout 放量 → pause/kill/回滚组合 → 信号可查 |
| update / sign | **永久 CLI/CI**（不进 UI 黑盒） |
| promote / rollout / pause / resume / kill / block | **UI 主路径**（已有 HTTP = (1)） |
| 回滚 | **不新造 rollback 服务**；UI 提供「一键回滚向导」= `block` 当前 + 指引/执行 promote 上一生产 digest |
| Quality | UI **只读列表 + 清除（需令牌）**；写入仍 device/Agent/`ship signal`；表用 `quality_signals`（migration 002） |
| 数据 | **不新增表**；复用 `candidates` / `rollouts` / `blocked` / `kills` / `pauses` / `quality_signals` / `cp_audit_events` |
| UI | 浅色；模块切换 + 候选表 + 右侧灰度/操作抽屉；禁止本地模拟 percent 冒充 CP |

## 2. 功能矩阵

| 功能 | 落点 | API / 工具 |
|------|------|------------|
| 按 module 列 staging/production 候选 | UI | `GET /v1/js-updates` |
| 看 digest / update_id / platform / fingerprint | UI | 同上 |
| 开灰度 / 步进 / 暂停 / 恢复 / SLO 暂停 | UI | `POST /v1/rollout/*` · `GET /v1/rollouts` |
| 上报/查看 SLI（可选高级） | UI 只读为主；写入可 CLI | `POST /v1/sli` |
| 晋级生产 | UI | `POST /v1/promote` |
| Block 候选 | UI（危险确认） | `POST /v1/block` |
| Kill / Pause module | UI（危险确认） | `POST /v1/kill` · `/v1/pause` · `/v1/resume` |
| 回滚向导 | UI | block + promote 上一生产 |
| Quality 信号列表/清除 | UI | 拟 `GET/DELETE /v1/quality-signals`（#388） |
| update / pack | CLI | `ship update` |
| sign | CLI | `ship sign` |
| release→staging | CLI | `ship release` |
| 设备 check 调试 | CLI/curl | `GET /v1/js-updates/check` |
| 壳变更矩阵阻断 | 已有 promote 门 | 只读展示失败原因 |

## 3. 与壳台交接

壳侧交付「可装宿主 digest + fingerprint」后，离线包台：

- 总览/本页提示：**当前生产壳指纹** vs 候选 `runtime_fingerprint`  
- 不在离线包台装 APK  

## 4. 交互流

1. 选 module → 看预发/生产表  
2. 预发选中 →（确认质量信号清空或可接受）→ promote  
3. 生产包 → start rollout → advance/tick → full  
4. 异常 → pause / kill 或回滚向导  
5. 全程操作进 `cp_audit_events`（实现阶段接线）

## 5. UI 信息架构

- 左：module 列表  
- 中：候选表（环境 · platform · update_id · digest · 门禁摘要）  
- 右：灰度仪表（**仅** `GET /v1/rollouts` 真实数据）+ 操作按钮  
- 底/抽屉：quality 信号表  
- 空态：指引 `ship update` → `sign` → `release`

## 6. 非目标

网页打包签名、独立 rollback 微服务、用量假数据、应用商店、多租户审批流。
