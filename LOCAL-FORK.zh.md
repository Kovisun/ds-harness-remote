# 本机使用的 ds-harness-remote（Kovisun 维护版）

这个 fork 只做一件事：**让 DSH Go 手机端在中继连接下能真正永久删除会话**。

## 现状

- 基线：上游 `liguobao/ds-harness-remote` **v0.6.10**（2026-12-11 发布；跨设备模型共享、按轮审查代码变更、Codex/Kimi Code/DS-Bot 适配、连接诊断改进，Host 支持 DSH 0.2.3-alpha.4 与 0.3 系列）。
- 唯一补丁：`packages/plugin/src/harness-remote-bridge.ts`
  1. `HARNESS_REMOTE_ALLOWLIST` 放行 `session/delete`、`session/deletion`；
  2. `call()` 在 Gateway 之前用进程级钩子 `globalThis.__dshSessionDeletion` 回答这两个端点（该钩子由 DSH 插件 `dsh-session-delete` 发布）。
- 上游仍未支持删除（白名单里没有这两个端点），所以补丁必须留着。
- 另外两个与插件无关的本地改动仍留在仓库里，供自建服务端参考：`apps/server` 的刷新令牌寿命开关（`DSH_SERVER_REFRESH_TOKEN_TTL_DAYS`、`DSH_SERVER_REFRESH_TOKEN_SLIDING`，见 `SERVER-TOKENS.zh.md`）。线上 VPS 目前用的是官方镜像 + 产物级补丁，不依赖这里的源码。

## 本机怎么装（只跟本仓库，不跟 npm 官方）

1. 取 npm 包 `ds-harness-remote@0.6.10` 的 tarball（含编译好的 `dist/`）；
2. 对 `dist/index.js` 打上面同一处补丁（源码补丁在本仓库）；
3. 版本号改成 **`0.6.11-fork.1`**：比官方 `0.6.10` 高，DSH 插件管理器因此不会提示「↑ 0.6.10 可升级」把补丁覆盖回官方包；
4. 打成 `ds-harness-remote-0.6.11-fork.1.tgz`，作为 release 资产挂在仓库里；
5. DSH 桌面 profile `~/.dsh/profiles/desktop/package.json` 用这个 URL 引用：

```json
"ds-harness-remote": "https://github.com/Kovisun/ds-harness-remote/releases/download/v0.6.11-fork.1/ds-harness-remote-0.6.11-fork.1.tgz"
```

- release：<https://github.com/Kovisun/ds-harness-remote/releases/tag/v0.6.11-fork.1>
- tarball sha256：`58faf5bc841f2716ee319627d9911a016b66f3d8dd5e90a308f1ddcdfe8ee054`

本地副本仍在 `/Users/admin/Documents/Pi/plugins/ds-harness-remote`，用于离线重装与调试。

## 升级流程

上游发新版时：取新 tarball → 打同一处补丁 → 版本号改成「官方版本号再进位一位 + `-fork.N`」（例如官方 0.6.10 → `0.6.11-fork.1`）→ 建 release、上传 tgz → 改 profile 里的 URL → `pnpm install` → 重启 DSH。

同时把本仓库的源码基线更新到新 tag，并核对两处锚点是否变化：

```bash
grep -n "'session/create'," packages/plugin/src/harness-remote-bridge.ts
grep -n "this.assertAllowed(params.endpoint)" packages/plugin/src/harness-remote-bridge.ts
```

只升级、不重新打补丁，中继就会把删除请求拒掉，手机端会退回「此主机不支持安全永久删除」。

## v0.6.10 升级记录（2026-12-13）

- 产物：npm `ds-harness-remote@0.6.10` + 两处插入 → `0.6.11-fork.1`，`node --check dist/index.js` 通过。
- 两处锚点在 0.6.10 里仍在（白名单 `session/create` 之后、unary `call()` 的 `assertAllowed` 之后），补丁语义与 0.6.9 完全一致。
- 注意 0.6.10 的 bundle 里 `"session/create",` 出现两处（另一处是 `SESSION_LIST_INVALIDATING_ENDPOINTS`），打补丁时必须按 `session/control → session/create → session/follow` 这段上下文定位，否则会插错集合。
- 实测（本机 Host + 已有 `self-hosted/0.1.0` 中继）：`server control connection online`，手机 `01a20772` 的 WebRTC 数据通道重建成功，`authenticated peer channel ready`，删除端点仍在白名单内。
