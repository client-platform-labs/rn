# Ops Admin UI 原型（设计源 · 非生产交付）

父图 [#402](https://github.com/client-platform-labs/rn/issues/402) · IA [#411](https://github.com/client-platform-labs/rn/issues/411) · 数据 [#410](https://github.com/client-platform-labs/rn/issues/410)

## 打开方式

```bash
# 任意静态服务器，或直接用浏览器打开 index.html
cd docs/ops-admin/prototype
python3 -m http.server 8765
# http://127.0.0.1:8765/
```

| 文件 | 对应 |
|------|------|
| `index.html` | 总览 |
| `host.html` | 壳装包台 |
| `js.html` | 离线包发版台 |
| `theme.css` | 浅色企业主题 |

列表数据为**示意**（页顶黄条标明）。交互结构（筛选、选中、抽屉、角色藏按钮）可评审；接真 CP 属于后续 `apps/ops-admin` 脚手架（#408）。

**不要**把本目录当成企业生产后台；**不要**与 `packages/ship/static/portal` 混淆为同一产品落点。
