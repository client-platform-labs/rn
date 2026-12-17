# 发布门户（portal）本地运维

Map E 装包台 / JS 发版台 + **总览**，由同一 `ship cp-serve` 进程托管（`packages/ship/static/portal/`）。非多租户。

## 启动

```bash
# cwd = 应用仓（或任意含/可写 .rn/delivery 的项目根）
node /path/to/rn/packages/ship/bin/ship.mjs cp-serve --port 4040
open http://127.0.0.1:4040/portal/
```

- `/portal/` — **先看这**：服务是否正常、预发/生产包数量、建议下一步（白话）
- `/portal/host` — **壳装包台**（真实候选、下载、adb 命令、可选晋级）
- `/portal/host-lab` — Map E 演示原型（非运维入口）
- `/portal/js` — 离线包台（仍含原型面；打包签名仍用 CLI）

鉴权：未设 `RN_CP_TOKEN` 时读操作一般可直接用；若开启，顶栏「访问令牌」与 env 一致即可。

## 角色对照

| 角色 | 入口 | UI | CLI |
|------|------|----|-----|
| 平台运维 | 总览 | 健康与摘要 | cp-serve、备份、密钥 |
| 壳运维 | Host | 候选 / 装测提示 | `ship build` · `release --install` |
| 离线包运维 | JS | 候选 / 灰度 / promote | `update` · `sign` · quality gate |

细节与文件清单见 [`packages/ship/static/portal/README.md`](../../../packages/ship/static/portal/README.md)。三角色职责见 [`roles-matrix.md`](./roles-matrix.md)。
