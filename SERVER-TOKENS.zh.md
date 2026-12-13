# 自建中继服务器：设备令牌有效期

上游 `apps/server/src/store.ts` 里刷新令牌的有效期是**硬编码 30 天**，而且轮换时**沿用原始到期时间**（v0.6.9 是 `issue(deviceId, record.expires, …)`，v0.6.10 改名为 `prepareIssue`）。也就是说：

- 访问令牌（1 小时）会自动轮换，不需要管；
- 刷新令牌从设备授权那一刻起算 30 天，**用得再勤也不会延长**；
- 超过 30 天没被重新授权 → 客户端报 `ACCOUNT_AUTH_REQUIRED / refresh_token_expired`，主机控制连接断开，手机端连接全被拒（日志：`connection rejected by account authorization`）。

本 fork 增加了两个环境变量（默认行为与上游一致）：

| 变量 | 作用 | 默认 |
|---|---|---|
| `DSH_SERVER_REFRESH_TOKEN_SLIDING` | `1` = 每次轮换都续期（滑动窗口），活跃设备永不掉线 | `0`（上游语义） |
| `DSH_SERVER_REFRESH_TOKEN_TTL_DAYS` | 刷新令牌有效期（天），`0` = 永不过期 | `30` |

推荐配置（既不用管期限，也不改上游语义太多）：

```env
# 本机采用：刷新令牌永不过期
DSH_SERVER_REFRESH_TOKEN_TTL_DAYS=0
# 想保留期限但要自动续期，则改成：
# DSH_SERVER_REFRESH_TOKEN_TTL_DAYS=3650
# DSH_SERVER_REFRESH_TOKEN_SLIDING=1
```

实测（`TTL_DAYS=0` 启动服务、注册一台 host 设备）：

```
refreshTokenExpiresAt = 9008996225960928   # ≈ 1.04 亿天后，等于永不过期
```

## 部署

服务器端改动只影响 `apps/server`，客户端插件无需升级：

```bash
git clone https://github.com/Kovisun/ds-harness-remote.git
cd ds-harness-remote
pnpm install --frozen-lockfile
pnpm --filter @dsh-remote/server build
# docker compose 部署时把上面两个变量写进 .env / compose environment
```

`DSH_SERVER_REFRESH_TOKEN_TTL_DAYS=0` 启动时，store 会把 state.json 里所有仍带旧到期时间的刷新令牌一并改成 `8.64e15`（约 27 万年），所以**已授权设备不用重新登录**；改成其他天数时同理不追溯，旧令牌按原到期时间走完这一轮。

## 线上部署现状（自建服务器 38.207.179.25:57777）

- 运行镜像：`dsh-remote-server:ttl0` —— 基于原有的 `dsh-remote-server:8char`（官方 ghcr 镜像 + 密码下限 8 位），**只替换 `/app/dist/store.js`**，把刷新令牌到期时间改成固定 `8.64e15`（约 27 万年），协议与服务端其余代码完全不动。
- 现有设备的 102 个刷新令牌已在 `state.json` 里一并改成该到期时间（8 台设备未变）。
- 备份：`/opt/dsh-remote/compose.yaml.bak-before-ttl0`、`/opt/dsh-remote/.env.bak-*`、`/root/dsh-server-data-20261211-064430.tgz`（改前的完整数据卷）。

**注意**：这是“打在官方镜像产物上的补丁”。以后拉新镜像时，要么重新按本节打一次 `store.js`，要么改用源码构建的本仓库 `apps/server`——同时把客户端插件升到同版本。源码级方案（`DSH_SERVER_REFRESH_TOKEN_TTL_DAYS` / `..._SLIDING`）已在 `apps/server` 里实现，v0.6.10 基线重新移植后通过 110 项测试（含 `tests/refresh-token-lifetime.test.ts` 的 3 项：永不过期跨轮换与重启、旧令牌启动时延长、滑动窗口只在开启时生效）。启用它需要把服务端镜像和客户端插件一起升到 0.6.10，当前线上仍是“官方镜像 + `store.js` 产物补丁”，暂未切换。
