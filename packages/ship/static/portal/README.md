# CP 发布台（运维门户原型）

父图 [#383](https://github.com/client-platform-labs/rn/issues/383) · 原型票 #389–#391 · 决议 #385–#388

浅色企业控制台；接真实 CP 读/写合同；缺审计/质量 HTTP 时软失败，不冒充假数据。

## 路由

| 路径 | 页面 | 说明 |
|------|------|------|
| `/portal/` · `/portal/overview` | `overview.html` | 总览与角色分流 |
| `/portal/host` | `host-ops.html` | 壳装包台 |
| `/portal/js` | `js-ops.html` | 离线包发版台 |
| `/portal/install/:digest` | `install.html` | 安装页 / 扫码骨架 |
| `/portal/host-lab` | `host-distribution.html` | Map E 演示（非日常） |
| `/portal/js-lab` | `js-offline-publish.html` | Map E 演示（非日常） |
| `/portal/relation` | `shell-bundle-relation.html` | 壳↔包（可选） |

共享：`portal-theme.css` · `portal-chrome.js`（导航 + 角色视图 + Bearer）· `portal-live.js` · `portal-api.js`

## 本地打开

```bash
cd /Users/xuwei/Work/code/tiangong-host
node /Users/xuwei/Work/client-platform-labs/rn/packages/ship/bin/ship.mjs cp-serve --port 4040
# http://127.0.0.1:4040/portal/
```
