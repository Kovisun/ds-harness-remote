# 自建中继服务器：设备令牌有效期

上游 `apps/server/src/store.ts` 的刷新令牌默认有效期是 **30 天**。v0.7.0 起上游原生加入两个开关：

| 上游变量 | 作用 | 默认 |
|---|---|---|
| `DSH_SERVER_REFRESH_SLIDING_ENABLED` | `1` = 每次轮换续期 30 天 | `0` |
| `DSH_SERVER_REFRESH_MAX_LIFETIME_DAYS` | 开启滑动时可选，30–36500 天总期限 | 不限 |

但上游仍不支持「永不过期」。本 fork 在 v0.7.0 的 `RefreshPolicy` 上保留旧变量（默认行为仍与上游一致）：

| 变量 | 作用 | 默认 |
|---|---|---|
| `DSH_SERVER_REFRESH_TOKEN_TTL_DAYS` | `0` = 永不过期（强制滑动）；N = 使用 N 天窗口（1–36500） | 未设置（30 天） |
| `DSH_SERVER_REFRESH_TOKEN_SLIDING` | `1` = 每次轮换续期 | `0`（上游语义） |
| `DSH_SERVER_REFRESH_MAX_LIFETIME_DAYS` | 仍可与上面组合，作为总期限上限 | 不限 |

推荐（本机）：`DSH_SERVER_REFRESH_TOKEN_TTL_DAYS=0` —— 永不过期。启动时会把 `state.json` 中已有 refresh token（以及 recovery 记录里的 `refreshExpires`）统一延长到 `8.64e15`（约 27 万年），并补齐旧令牌的 `startedAt`，所以**已授权设备不用重新登录**。

## 部署

```bash
git clone https://github.com/Kovisun/ds-harness-remote.git
cd ds-harness-remote
pnpm install --frozen-lockfile
pnpm --filter @dsh-remote/server build
# compose/.env 里设置 DSH_SERVER_REFRESH_TOKEN_TTL_DAYS=0
```

## 线上部署现状（自建服务器 38.207.179.25:57777）

- 运行镜像：`dsh-remote-server:ttl0` —— 基于 0.6.9 时代官方镜像 + 产物级 `store.js` 补丁，把 refresh token 到期时间写死为 `8.64e15`；协议与服务端其余代码未动。
- v0.7.0 插件与该旧服务端握手仍需实测确认；如果协议不兼容，需要按上面的部署步骤把服务端和插件成对升级（并重新应用永不过期设置）。
- 备份：`/opt/dsh-remote/compose.yaml.bak-before-ttl0`、`/opt/dsh-remote/.env.bak-*`、`/root/dsh-server-data-20261211-064430.tgz`。
