# 运维管理后台 · UI 信息架构与交互

GitHub: [#411](https://github.com/client-platform-labs/rn/issues/411) · 父图 [#402](https://github.com/client-platform-labs/rn/issues/402)  
专家拍板：2026-12-17  
可打开原型：[`prototype/`](./prototype/README.md)

## 0. 产品定位

| 是 | 不是 |
|----|------|
| **独立 Admin 应用**的 IA / 交互合同 | `ship/static/portal` 产品落点 |
| 浅色企业控制台；三角色视图 | 暗色 demo、模拟装机主按钮 |
| 数据全走 CP HTTP（见 [DATA-MODEL.md](./DATA-MODEL.md)） | 浏览器本地假灰度 / 假用量 |

`ship/static/portal` 仅作 Reference；企业交付与扩展以本 IA + 未来 `apps/ops-admin` 为准。

---

## 1. 全局壳

```
┌─────────────────────────────────────────────────────────┐
│ 品牌「发布台」  总览 | 壳装包 | 离线包发版     [角色▾] [令牌] │
├─────────────────────────────────────────────────────────┤
│ 页头：标题 · 一句话职责 · 刷新/时间戳                      │
│ 主区：列表 + 右抽屉 / 或总览卡片                          │
└─────────────────────────────────────────────────────────┘
```

| 元素 | 行为 |
|------|------|
| 导航 | 三主入口；`relation` 二期；Reference lab 链接放页脚「高级」 |
| 角色视图 | 平台 / 壳 / 离线包 — **只藏按钮**，不换路由权限模型（v1） |
| 令牌 | Bearer；401 时顶栏高亮；不写死密钥 |
| 视觉 | 白底、灰分区、蓝主色、IBM Plex / 系统中文黑体 |

---

## 2. 页面与路由（Admin）

| 路由（建议） | 名称 | 主角色 | 数据 |
|--------------|------|--------|------|
| `/` | 总览 | 平台 | health/ready/service · candidates 计数 · rollouts · audit/quality 摘要 |
| `/host` | 壳装包台 | 壳 | candidates（壳）· install-audit · blobs · install 页 |
| `/js` | 离线包发版台 | 离线包 | js-updates · rollouts · promote/kill… · quality |
| `/host/install/:digest` | 安装页 | 壳/手机 | blobs · ios plist |
| `/audit`（可选） | 平台审计 | 平台 | `/v1/audit` 全量 |

---

## 3. 关键流

### 3.1 总览

1. 进入 → 拉 snapshot（soft-fail 单项不整页挂）  
2. **判定条**：未连通 / 未就绪 / 空仓 / 有暂停灰度 / 正常  
3. **交接条**：有预发壳 → 去壳台；有审计 → 壳台审计；有预发 JS → 离线包台  
4. **建议下一步** 3 条内  
5. 灰度表只读；点模块可跳 `/js?module=`

### 3.2 壳装包

1. 滤环境 / 平台 / 搜索 → 选行  
2. 右抽屉：元数据 · 下载 · 复制 adb · **打开安装页** · 审计时间线  
3. **无「晋级生产」主按钮**（壳 promote = CLI；文案指引）  
4. 空态：`ship build` → `release`（文档链，不内嵌黑盒 build）

### 3.3 离线包发版

1. 左 module 列表 → 中候选表 → 右操作/灰度  
2. 预发选中 → 看 quality → **晋级**  
3. 生产选中 → 开灰度 → 步进 / 暂停 / 恢复  
4. 危险：Kill / 暂停模块 — 二次确认  
5. **回滚向导**：确认 → block 当前 → promote 上一生产（无独立 rollback 服务）  
6. 灰度 % **只读 CP**；禁止本地滑杆冒充

### 3.4 安装页

- 展示 digest / 下载；iOS：plist + itms-services（须 HTTPS 生产）  
- 无审计写：由 Agent / 设备 POST install-audit  

---

## 4. 角色 × 可见操作

| 操作 | 平台 | 壳 | 离线包 |
|------|------|----|--------|
| 看总览/列表/下载 | ✓ | ✓ | ✓ |
| 安装页 / 复制装机命令 | ✓ | ✓ | 只读提示 |
| 宿主 promote | CLI 文案 | CLI 文案 | — |
| JS promote / rollout / kill | ✓ | 隐藏 | ✓ |
| 清 quality | ✓ | 隐藏 | ✓ |

服务端仍 admin/viewer；视图只做 UX 约束。

---

## 5. 空态 / 错误态

| 状态 | UI |
|------|----|
| CP 未起 | 红条 + 可复制部署命令（交付文档中的真实命令，禁止 `/path/to`） |
| 401 | 顶栏令牌 |
| 空仓 | 「空仓不是故障」+ 进仓 CLI |
| 接口未接线 | 黄条 soft-fail（实现后应消失） |
| promote 被拒 | 展示门禁原因 + 链 quality |

---

## 6. 原型范围与非目标

**本票交付：** `docs/ops-admin/prototype/` 可本地打开的浅色静态原型（示意数据标注「示意」，交互结构可评审）。

**非目标：** 当作生产 Admin；绑死在 `ship/static/portal`；实现 IdP / 插件系统（#404）。

---

## 7. 决议摘要

| 项 | 决定 |
|----|------|
| 导航 | 总览 · 壳 · 离线包 |
| 壳 promote | UI 不做 |
| 回滚 | 向导 = block + promote |
| 落点 | 独立 Admin；本目录 = 设计源 |
