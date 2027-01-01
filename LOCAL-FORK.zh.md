# 本机使用的 ds-harness-remote（Kovisun 维护版）

这个 fork 的唯一目的：**让本机的 `ds-harness-remote` 支持远程永久删除会话，且始终从 `Kovisun/ds-harness-remote` 升级，不跟随 npm 官方提示**。

## 现状（基线 v0.7.0）

- 基线：上游 `liguobao/ds-harness-remote` **v0.7.0**（2027-01-01 发布；移动端应用中心 / DSH Grind 课堂 / 用量概览、Harness 0.4 执行主机、Server 设备凭据滑动续期）。
- DSH 0.4.1-alpha.2 起，官方已在 `workspace/deleteSession` 提供完整的永久删除（同时清理子智能体、侧边对话、定时任务）和桌面端菜单项，因此本机**不再需要旧的 `dsh-session-delete` 桌面插件**（已从 profile 移除）。
- 但仍需保留两处中继补丁：`packages/plugin/src/harness-remote-bridge.ts`
  1. `HARNESS_REMOTE_ALLOWLIST` 增加官方端点 `workspace/deleteSession`（供已更新的客户端直接调用），并保留旧别名 `session/delete`、`session/deletion`；
  2. `call()` 把旧 DSH Go fork 仍在使用的 `session/deletion` 回答为 `{ supported: true, version: 1 }`，把 `session/delete` 翻译为官方 Gateway 的 `workspace/deleteSession`，返回 `{ deleted: true, sessionId, deletedSessionIds }` 并刷新 session 列表缓存；
  3. `SESSION_LIST_INVALIDATING_ENDPOINTS` 加入 `workspace/deleteSession`。
- 旧版 DSH 0.3.x 若需要远程删除，仍可安装旧 `dsh-session-delete` 插件 + 上一代 fork 0.6.13-fork.1；0.7.1-fork.1 是为 DSH 0.4.1+ 设计的。
- `apps/server` 的刷新令牌开关（`DSH_SERVER_REFRESH_TOKEN_TTL_DAYS=0` 永不过期等，见 `SERVER-TOKENS.zh.md`）继续保留；上游 0.7.0 已自带 `DSH_SERVER_REFRESH_SLIDING_ENABLED` / `DSH_SERVER_REFRESH_MAX_LIFETIME_DAYS`，本 fork 的旧变量在其上兼容实现。

## 本机怎么装（只跟本仓库，不跟 npm 官方）

1. 取上游 release 包 `ds-harness-remote-0.7.0.tgz`（含编译好的 `dist/`）；
2. 对 `dist/index.js` 打上面同一处补丁（源码补丁在本仓库）；
3. 版本号改成 **`0.7.1-fork.1`**：比官方 `0.7.0` 高，DSH 插件管理器因此不会提示「↑ 0.7.0 可升级」把补丁覆盖回官方包；
4. 打成 `ds-harness-remote-0.7.1-fork.1.tgz`，作为 release 资产挂在仓库里；
5. DSH 桌面 profile `~/.dsh/profiles/desktop/package.json` 用这个 URL 引用：

```json
"ds-harness-remote": "https://github.com/Kovisun/ds-harness-remote/releases/download/v0.7.1-fork.1/ds-harness-remote-0.7.1-fork.1.tgz"
```

- release：<https://github.com/Kovisun/ds-harness-remote/releases/tag/v0.7.1-fork.1>
- tarball sha256：`9ba682f6190bf2b0aae0d1d1827fdda4bbb6b6a3e25a67f878b097124eff30c6`

本地副本仍在 `/Users/admin/Documents/Pi/plugins/ds-harness-remote`，用于离线重装与调试。

## 升级流程

上游发新版时：取新 tarball → 打同一处补丁 → 版本号改成「官方版本号再进位一位 + `-fork.N`」（例如官方 0.7.0 → `0.7.1-fork.1`）→ 建 release、上传 tgz → 改 profile 里的 URL → `pnpm install` → 重启 DSH。

同时把本仓库的源码基线更新到新 tag，并核对锚点是否变化：

```bash
grep -n "'session/create'," packages/plugin/src/harness-remote-bridge.ts
grep -n "this.assertAllowed(params.endpoint)" packages/plugin/src/harness-remote-bridge.ts
```

只升级、不重新打补丁，中继就会把删除请求拒掉，旧手机端的永久删除会退回不可用。

## v0.7.0 升级记录（2027-01-01）

- 产物：上游 `ds-harness-remote@0.7.0` + 三处插入 → `0.7.1-fork.1`，`node --check dist/index.js` 通过。
- 0.7.0 的 bundle 里 unary `call()` 的下一行从 `core03Streams` 改名为 `streamOnlyCalls`；锚点已按新名字更新。
- 0.7.0 的 `"session/delete"` 已出现两处（Kimi/ACP 客户端内部逻辑），但白名单与 Gateway 仍没有该端点、也没有 `workspace/deleteSession`；必须按 `session/control → session/create → session/follow` 上下文定位。
- 0.7.0 的 peer 范围显式包含 `>=0.4.1-0` 等 DSH 0.4 系列，并允许 Cordis 4.3.1-alpha.1（`4.3.1-alpha.1` 在 `>=4.0.1 <5` 内）。
