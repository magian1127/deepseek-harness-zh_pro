# 开发指南

本文档说明插件格式、本地化机制、设置链路和修改流程。运行架构见
[`architecture.md`](architecture.md)，用户可见默认值见 [`behavior.md`](behavior.md)。

## 运行时真值

DSH checkout 只能作为源码参考。词典、硬编码文案和命令说明必须以 active profile 实际加载的
包为准；checkout 与部署版可能处于不同版本。

Windows 下可先定位 DSH 根目录：

```powershell
$dshRoot = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $env:USERPROFILE '.dsh' }
$runtimePackages = Join-Path $dshRoot 'profiles\node_modules\@deepseek-ai'
```

再对目标包的 `lib` 目录使用 `Select-String`。`verify-pairs.cjs` 中的 `UPSTREAM` 也必须来自
部署版，而不是凭 checkout 源码填写。

## TypeScript 源码与构建

`src/` 是唯一手写源码目录：主机模块位于 `src/lib/*.ts`，CLI 位于 `src/bin/*.mts`，
构建脚本位于 `src/scripts/*.mts`，浏览器片段位于 `src/lib/client/**/*.ts`。`lib/`、`bin/`、
根目录的 `verify-*.{cjs,mjs}` 和 `scripts/*.mjs` 是可发布构建产物，不能把它们当作源码单独修改。
`tsconfig.json` 检查主机/CLI，`tsconfig.client.json` 检查浏览器片段，`tsconfig.tests.json`
只负责把动态 mock 回归脚本转译为兼容的 `.cjs`/`.mjs`。

```powershell
pnpm install
npm run typecheck
npm run build
npm test
```

`npm run build` 先用 `tsc` 生成主机、CLI、测试和构建脚本，再转译客户端 TypeScript 片段并
生成经典 `lib/client.js`。`.tsbuild/` 和根目录 `lib/`、`bin/`、`scripts/` 都不进入 Git；
首次源码安装由 `prepare` 自动构建，之后即可运行 `node bin/dsh-zh.mjs install --link $PWD`。

## package.json 与 bundle

以下声明缺一不可：

- `type: module`、`main: lib/index.js`、`types: lib/index.d.ts`；
- bin `dsh-zh → bin/dsh-zh.mjs`；
- exports：`.`、`./client`、`./cordis.patch.yml`、`./package.json`；
- `dsh.bundle.patch → ./cordis.patch.yml`；
- `dsh.client` 的 web 平台、立即加载和依赖包名。

### `engines` 门禁（DSH 0.2.1 起；当前基线 0.4.1-alpha.1）

DSH 0.2.1 的 plugin-compatibility（`packages/boot/app-boot/src/plugin-compatibility.ts`）
先看清单有没有 `engines.dsh`：**有则它单独决定结果，`peerDependencies` 完全被忽略**；
没有才回退到 peer 规则。判定用 `semver.satisfies(v, range, { includePrerelease: true })`，
所以 `0.2.1-rc.2` 这类预发布版本不会因为缺 `includePrerelease` 被误判。

本仓库声明：

```jsonc
"engines": {
  "node": "^22.19.0 || >=24.0.0",
  "dsh": ">=0.4.1-alpha.1 <0.5.0-0"
}
```

- `engines` 必须始终是**对象**，`engines.dsh` 必须是**字符串**，否则该包被拒绝加载。
- 保留 `node` 键，只新增 `dsh` 键；不要把 `engines` 改成字符串或数组。
- `engines.dsh` 里写 `workspace:*` / `workspace:^` 一律判不兼容（只有 peer 才允许 workspace 协议）。
- **下界 = 本次实际适配并验证过的 release tag**（当前 `dsh-v0.4.1-alpha.1`）。每次适配新的 DSH
  版本后**必须**同一次抬高下界：安装、bundle 载入、patch 行准入与插件市场都只读这一个字段，
  npm / GitHub / tarball / `link:` / 手写 patch 行没有例外；保留旧下界等于让旧版 DSH 继续
  安装新版插件。
- **上界用下一个主版本的 `-0` 哨兵**：`<0.5.0` 会**放行** `0.5.0-alpha.1`（预发布排序低于
  0.5.0），`<0.5.0-0` 才能把整条 0.5.0 预发布线排除，同时保留 `0.4.x` 的预发布。
- 下界是**闭区间起点**：`>=0.4.1-alpha.1` 含 `0.4.1-alpha.1` 本身，**不能**拿它做负向样本；
  负向样本用 `0.4.0-alpha.1`（低一档）或 `0.5.0-alpha.1`（验上界）。
- 改完用共享验证器核对（直接调用官方 `evaluatePluginCompatibility`，不是复刻逻辑），
  **正向与负向都要跑**：

```powershell
# 在插件工作区根目录（Node >= 23.6 可直接 node；Node 22 用 checkout 的 npx tsx）
$env:DSH_CHECKOUT = '<deepseek-harness 检出根目录>'
node scripts/check-engines-dsh.mjs deepseek-harness-zh_pro                          # 正向：必须退出 0
node scripts/check-engines-dsh.mjs --runtime 0.4.0-alpha.1 deepseek-harness-zh_pro   # 负向：必须退出 1
```

`./package.json` 导出用于 client-modules 扫描；缺失时插件可能被静默跳过并返回 404。
`bin/dsh-zh.mjs` 与 `bin/cli/*.mjs` 是发布时生成的运行入口，不进入 Git；`prepare` 和 `prepack`
会在需要时从 `src/bin/` 生成完整 CLI 层。

`dsh.client.inject` 写客户端**包名依赖**，用于构建加载图；浏览器插件的 `exports.inject`
写 Cordis **服务名**。当前硬依赖是 `locale`、`slots`，`configForms`（DSH 0.1.7+，接替已退役的
`settingsScope`）使用 `ctx.inject`
可选绑定，缺失时只禁用提示词设置。

## 客户端文件格式

`lib/client.js` 是浏览器经典脚本，不经过 ESM 转换。它是**构建产物**：TypeScript 源码按职责拆在
`src/lib/client/` 下，由 `scripts/build-client.mjs` 按固定顺序转译并拼接生成（`npm test` 会自动先构建）：

- `src/lib/client/data/`：语言相关数据（`settings-dicts.ts` 设置页文案、`terms.ts` 术语词典、
  `zh-dict.ts` 整句覆盖/部分翻译、`dom-labels.ts` DOM 精确映射、`traj-patterns.ts` 轨迹正则）；
- `src/lib/client/logic/`：状态与逻辑（`settings-store.ts`、`search-credential.ts` 搜索凭据状态、
  `prompt-store.ts`、`format-utils.ts`、
  `settings-section.ts` 设置页组件、`auto-archive.ts`、`register.ts`、`dom-enhance.ts`、
  `session-menu.ts` 会话删除菜单（含批量项注入、批量执行与官方列表/搜索里的已删除会话行隐藏）、
  `session-batch.ts` 会话多选与批量操作
  （行首复选框 + 多选状态）、`archive-view.ts` 归档视图、`service-monitor.ts` 服务监控（共享轮询 + DOM 面板）、
  `service-monitor-tab.ts` 右栏 tab 两阶段注册（React 容器 + keyed 槽位）、
  `apply.ts`）；
- `src/lib/client/entry.ts`：客户端行为说明；`scripts/build-client.mjs` 负责生成包壳与导出，
  同时更新 `lib/client/` 下的旧路径生成快照，便于兼容既有审查工具。
  **片段顺序只在 `src/scripts/build-client.mts` 的 `BODY_ORDER` 里改**：`scripts/build-client.mjs`
  是它的编译产物，构建时会被覆盖（2026-09-23 踩过：只改产物导致新片段没进 `lib/client.js`，
  运行时报 `xxx is not defined`）。新增客户端片段必须同时登记进 `BODY_ORDER`，且排在
  使用它的片段之前。

改词典/文案/逻辑一律改 `src/lib/client/` 下的 TypeScript 源片段后重新构建，不要直接编辑
`lib/client.js`。

```js
window.__ModuleLoader__.load({
  id: 'deepseek-harness-zh_pro',
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    var React = require('react')

    exports.inject = ['locale', 'slots']
    exports.apply = apply
    return module.exports
  },
})
```

禁止在该文件中使用 ESM `import`/`export`。跨包引用通过工厂参数 `require()`，当前只引用
`react`。所有 effect、监听器、定时器、Slot、样式和服务包装都必须返回 disposer。

主机半边同样已拆分：`src/lib/index.ts` 只做装配（自迁移、提示词注册、热重载、监督器），
子系统在 `src/lib/constants.ts`、`src/lib/util.ts`、`src/lib/schemastery.ts`（静态 Config 的
schemastery 加载：DSH 0.1.7-rc 起宿主组合批次经模块 hooks 管线并发 import ESM，同步
require(esm) 会撞「not yet fully loaded」且同步重试无效；本模块用 `require.resolve` 只解析、
读 exports 的 import 条目做异步 `import` 预载（TLA），失败才同步兜底降级为无 schema）、
`src/lib/hot-reload.ts`、
`src/lib/chinese-prompt.ts`、`src/lib/assemble-patch.ts`（systemPrompt.assemble 的唯一
包装管线，chinese-prompt 与 model-locale 都以改写器形式注册）、`src/lib/model-locale.ts`
（模型请求中文化：persona/系统段落/工具说明/指引段落改写；匹配键、段落规则与工具名
映射在这一层组装）、`src/lib/prompt-zh-extra.ts`（0.2.3 新增/变动的长文本：
两句 persona、`timeline:planning`、CUA 指引段、codegraph 分段替换、新工具说明；
只放文本，不进匹配逻辑）、
`src/lib/context-locale.ts`（上下文注入中文化：
runtime-context 正文（contexts）改写 + 注入消息的 agent/pre-step 行级替换，见下文专节）、
`src/lib/hot-mount.ts`、`src/lib/trash.ts`（跨平台回收站）、
`src/lib/session-delete.ts`（会话删除编排与 `/dsh-zh/api` 路由分发）、`src/lib/service-monitor.ts`
（服务监控：本机监听端口扫描 + 基线 diff + 进程归属解析 + 快照与目录打开）、
`src/lib/diagnostics.ts`（`GET /dsh-zh/api/diagnostics`）、`src/lib/search-credential.ts`
（`GET|POST /dsh-zh/api/search-credential`：设置页「网络搜索」卡片的 API Key 读写；
  provider → 凭据 ref 走服务端白名单，响应只回脱敏提示，明文只落凭据文件）、
  `src/lib/plugin-sync.ts`（`GET|POST /dsh-zh/api/plugin-sync`：设置页「插件同步」卡片的差异计算与执行编排，
  见下文专节）、
  `src/lib/session-search-toggle.ts`（「智能搜索」会话级开关：会话状态表 +
  按 Agent 的 `tools.restrict({ deny })` 遮蔽 + `GET|POST /dsh-zh/api/search-toggle`，
  见下文专节）、
  `src/lib/credentials.ts`（凭据三层解析 + 凭据文件读写）；CLI 实现拆在 `src/bin/cli/`，`src/bin/dsh-zh.mts`
是转发导出并保留入口守卫的聚合入口。编译后对应的 `.js`/`.mjs` 文件供 DSH 和 npm 消费。

client-modules 会缓存某个包名是否为有效客户端包。结构错误被判定为非客户端包后，本插件应先修正格式，再走受控动态 Client 通道或等待自然重启，不把重启作为开发动作。

**设置页改动的可视验证（不需要运行中的 GUI）**：bundle 的 mock React 返回 `{type, props}`
纯对象，因此可以在 Node 里 `eval` `lib/client.js`、用 `apply(ctx)` 捕获设置页渲染函数、
把组件树序列化成静态 HTML，再用 Edge headless 截图。要点：`apply()` 的**第一个**调用就是
`registerSettingsSection`，所以后续 `install*` 因 mock 不全抛错也不影响捕获（try/catch）；
`ctx.slots.register(config, fn)` 即渲染函数来源。此法在 2026-09-23 抓到一个真实布局 bug：
把横向行样式 `zhRowTextStyle`（`flex: '1 1 180px'`）复用到纵向（column）容器时，主轴变成
高度、基准 180px 会撑出大片空白，必须 `Object.assign({}, zhRowTextStyle, { flex: '0 0 auto' })`。

`/dsh-zh/api/search-credential` 的行为回归在 `verify-cli.mts`（凭据文件读写保留其余条目与
注释、响应只回脱敏提示、非法输入一律拒绝、provider 白名单不接受任意 ref 名、环境变量优先、
清除只删目标键、文件不存在时创建）；设置页「网络搜索」卡的渲染回归在 `verify-pairs.cts`
（卡收起时开关不在平铺区、展开后开关 / Key 输入 / 保存 / 清除同卡、空草稿禁用保存、
未配置禁用清除、错误码 → 文案映射、状态行三种态）。该套 mock React 必须提供 bundle 用到的
全部 hook（`useEffect` 缺失会让设置页渲染直接抛错），新增 hook 用法时要同步补齐。

**设置草稿层（2026-10 起，解决逐项写入卡顿）**：设置页所有设置项不再即时写入
（`settingsStore.set` / `scope.set`）。改动先落进草稿，底部置底操作栏的「保存」才
一次性提交：主机字段用 `configForms.mutate(ops)` 原子提交（一次 revision fence、一次
文档广播），界面设置用 `settingsStore.setMany(patch)` 一次写盘且只通知一次订阅者，
「还原」清空草稿。逐项 `set` 每次都是一次网络提交 + 设置文档广播 + 整页重渲染，是用户
反馈「动一下卡一下」的根因；折叠态（卡片展开）、API Key 录入与插件同步属于操作/瞬时
状态，仍即时生效。提示词文本框用子组件 `DraftTextarea` 持有显示值、失焦才写草稿：
父组件是上千行的设置页，逐键 `setState` 会整页重渲染，长文本编辑的卡顿主要来自这里；
点「保存」前必然先触发失焦，草稿不会漏。
新增可写设置时必须走草稿（`setPendingLocal` / `setPendingHost`）并补 `verify-pairs`
的草稿契约断言（改动不立即写 store、保存后一次生效、还原丢弃、无草稿时按钮禁用），
否则会退回逐项即时写入。`verify-pairs` 的 mock React 因此实现了按组件函数分栈的
`useState`。

**草稿必须放在模块级 store，不能放组件 `useState`（2026-10-27 用户实测缺陷）**：
症状是「对话进行中根本没法改设置，改什么都瞬间跳回去」。根因不是写入失败，而是
设置分区由宿主 `renderSlot('settings.section', …, { only: active })` 渲染，**对话
流式输出会把分区重挂载**，组件状态随之清空，草稿凭空消失、输入框跳回已保存值。
草稿因此提升为模块级 `draftStore`（`local`/`host`/`status` 三项，`useSyncExternalStore`
订阅），`DraftTextarea` 与「排序位置」输入框的本地草稿同样改用模块级
`createScalarDraftStore`。**判定要点**：任何「组件重挂载后仍应保留」的状态都不能放在
`useState`；只有刷新页面才该清空的东西放模块级，需要跨刷新保留的才放 `localStorage`。
守护用例「分区重新挂载后草稿仍在」（`settingsRender()` 每次调用等价一次全新挂载）：
把 `draftStore.getSnapshot` 改成返回初始空草稿，该用例必须失败——已做变异测试确认。

**DOM 观察按帧合并（2026-10-27，同上缺陷的放大器）**：`dom-enhance` 的
`MutationObserver` 观察整个 `documentElement`（`childList`/`characterData`/`attributes`），
对话流式输出时 DSH 每个 token 都产生多条 mutation 记录；原先每条记录都直接跑
`runObservedPass`（内含 `querySelectorAll('[data-variant="think"]')` 两次全文档扫描 +
整树 `rewrite`），一帧内可执行上百次。现在记录先累积、用 `requestAnimationFrame`
每帧最多跑一次；没有 `requestAnimationFrame` 的环境（回归脚本 mock）退回同步执行，
语义不变。卸载后到达的帧回调被 `domStarted` 挡掉，不会对已还原的 DOM 再改写。

**置底结构契约（2026-10-23 实测回归）**：官方设置页把分区渲染进滚动容器
`.options`（`overflow-y: auto; padding: 0 24px 24px`），slot 包裹层是
`display: contents`。组件根因此也必须 `display: contents`，让「内容容器」和
「操作栏」并列为 `.options` 的**直接子元素**。把操作栏放进内容容器（它同时是最后一个
子元素）会让 sticky 的包含块底边等于操作栏自身底边——`bottom: 0` 无处可偏移，
操作栏随内容滚走、下方露出仍可点击的设置内容。操作栏背景用面板底色
`--dsw-alias-bg-layer-2`（`.options` 自身透明），否则滚动内容会透出。
`verify-pairs` 有结构断言守护（根 `display: contents`、操作栏是最后一个直接子元素、
`position: sticky` / `bottom: 0`、背景令牌）。

**错误码 → 文案的硬契约（2026-09-23 修复）**：只有主机 `SEARCH_CREDENTIAL_VALIDATION_CODES`
里的码才归因为「Key 不合法」；`not-found` 表示主机路由尚未载入（旧主机 + 新客户端，或本
版本新增路由后未重启 `dsh web`），必须提示重启而不是「Key 不合法」；其余一律走通用失败
文案并附错误码。客户端那份码表由 `verify-pairs` 与主机模块**逐项比对**，主机新增校验码而
客户端没跟上时会直接失败。**别再写「未知错误码 → 当作校验失败」的兜底**——那正是让用户
拿着完全合法的 key 看到「Key 不合法」的原因。

## locale 补丁

浏览器侧覆盖 `locale.translate`（DSH 0.1.2 起 `lookup` 不再公开；`bind` 的闭包在调用时解析 `this.translate`，因此实例覆盖对早于本插件 bind 的消费者同样生效），卸载时恢复原方法。仅当
`locale.getLocale().active === 'zh'` 且 `zhComplete` 开启时进入增强逻辑。

查找优先级：

1. `ZH` 整句覆盖；
2. `ZH_PARTIAL` 根据 `TERMS` 替换上游原句中的术语；
3. `'*'` 通用词兜底——**仅当上游值不含中文时**才替换。该表按「键名」跨命名空间命中，
   而 `empty`/`error`/`status`/`options` 这类通用键名在多个命名空间里都是**整句**，
   不判上游是否已本地化就会把整句压成一个词（2026-09-23 实测：`settings.plugins.empty`
   「本部署没有开放任何插件视图。」被压成「空」，`settings.pluginInventory.empty`
   「暂无插件。」同样中招）；
4. 原 locale 结果。

`TERMS` 是术语叫法的唯一来源。片段应带足够上下文、区分大小写，长片段放在前面；空译文表示
删除。删除术语时必须同步删除 `ZH_PARTIAL` 中的引用，否则 `resolvePairs` 会静默跳过悬空项。
上游已经写好的中文不做中文到中文的二次替换。

参数格式化在 `translate` 层修改特定参数后再执行模板插值，例如时长、tokens 和 tok/s；
不要用字符串后处理猜测模板结果。

### 升版 DSH 时的词典对齐与失效覆盖处理

DSH 每个版本都会继续把更多 zh 词典和硬编码文案就地本地化，本插件的覆盖会随版本逐步被
上游吸收，留下「不命中但无害」的死条目，或与上游新叫法冲突。升版后按以下步骤一次性对齐：

1. **只认运行时真值**：以 active profile 实际加载的包（`$DSH_HOME\profiles\node_modules\@deepseek-ai\`，
   每个包 `package.json` 的 version）为准，不凭 checkout 源码或旧 README 断言。diff 历史 tag
   （`git diff dsh-vX..dsh-vY --stat`）找出改动面，再对每个 `sha` 读具体 diff。
   **0.1.7-alpha.2 起这些包随包发布 `src/`，词典真值就是 `src/client/locales.ts`**
   （`chat` 命名空间是 `locale.ts`，无 s；部分文件不导出 `NS`，命名空间写在文件头注释里），
   比翻构建产物可靠得多。读它们有两个坑：pnpm 用符号链接存包，`Dirent.isDirectory()` 对软链
   为 false，必须 `statSync` 解析；文件含中文，Git Bash 的 `grep` 会当二进制跳过，用 Node
   `readFileSync` 判断才可靠。扫描脚本：`temp/inventory-dsh-locales.mjs`（清单）、
   `temp/find-missing-translations.mjs`（zh 值夹带英文且本插件未覆盖的键；记得先剥 `{占位符}`）。
2. **核对本插件所有覆盖键**：对 `terms.ts`、`zh-dict.ts`、`dom-labels.ts`、`format-utils.ts`
   引用的每个命名空间/键，从运行包生成 zh 词典真值逐项比对。优先怀疑上游已本地化的点：
   权限预设标签与 confirm 文案、trajectory 工具栏、插件清单页、settings 系列、新 UI 组件
   的残留单元。示例：0.1.2-alpha.2 起权限预设由上游本地化（仅可查看/可写入工作区/完全权限），
   trajectory 整表中文，plugin-inventory 重写后 cordis 状态键消失；**0.1.7-alpha.2 起
   `settings.plugins` 只剩 5 个键**（插件配置表单搬到侧栏插件页、由各插件 schemastery
   `Config` 自动投影），旧的 `agentLoopTitle`/`subagentModelSelection*` 等 10 条补丁实测失效。
   **判「失效」要在源码与 `lib/client.js` 两边都查**（曾误以为「搬到别的命名空间」，实测
   两处都是 0 处出现）。
   另注意：插件页的**卡片标题/字段标签属 Config 元数据（数据层），不在任何词典里**，
   词典补丁覆盖不到，只能走 DOM/数据层。
3. **处置**：被上游完全本地化且叫法一致的覆盖直接删除（`terms.ts` + `zh-dict.ts`/`dom-labels.ts`
   的引用一起清，禁止只删一边留下悬空引用）；叫法不同时按用户决定「以上游为主」跟随上游并从
   行为契约移除自定义叫法；host 仍下发英文的数据（如权限描述）保留 DOM 层覆盖；新增键（如
   turnUsage/turnTime 的 `tok`/`token` 残留）补成术语引用。
4. **同步回归**：`verify-pairs.cjs` 的 `UPSTREAM` 必须与部署版真实词典一致（不凭旧版本摘录），
   `EXPECT` 相应更新；DOM 夹具若覆盖文本已删，改用仍有效的映射文本。跑 `npm test` 三组回归全绿
   后才算完成。
5. **核对段落守卫（`SECTION_ZH` / `SYSTEM_SECTION_ZH` 的 `match` / `en`）**——**这一步不做就会
   静默漏译**：`model-locale.ts` 的每条段落规则都靠一个特征片段（`match`）或逐字原文（`en`）守卫，
   只有原文**包含该片段**才替换。上游**改写段落文本**时守卫失配，该段落整段退回英文，
   而 `npm test` 的三组回归**都不覆盖段落规则**，所以不会有任何失败提示。
   2026-09-23 实测即此因：0.1.7 把 `context:file-reference` 与 `ui:deliverable-file-references` 的
   `FILE_REFERENCE_PROMPT` 整段重写（前者开头从「are workspace paths」改为
   「are paths the user explicitly referenced」，后者 8 句全换），两段一直显示英文。
   升版后跑 `node temp/check-section-guards.mjs`：把每条 `match`/`en`/`replacements.en` 片段在部署版
   `packages/` 里搜一遍，**0 命中即失配**。失配的按新原文改 `match` 并同步译文；若某 section 在
   部署树里**已不存在**（如 0.1.7 的 `tool:cordis`，其守卫一直失配、从未生效），整条规则连同
   专属常量文件一起删。**守卫片段里避免用撇号**（源码里写作 `\'`，逐字搜索会落空）；
   脚本已对 haystack 做反转义兜底，但单行无转义的片段最稳。

   **2026-10-18（0.2.1-rc.2）新增两条铁律，两者都会造成「搜不到 → 误报」或「不命中 → 漏译」：**

   - **守卫必须按「渲染后文本」判定，不能按源码字面搜。** `tool:workflow` 的段落文本是
     模板 `` `Use the ${toolName} tool ONLY when …` ``（`toolName` 默认 `workflow`），
     `mcp-resource-servers` 用 `+` 跨行拼接，`tool:subagent` 内嵌动态工具名列表——这些
     在源码里都不以完整字面出现，字面搜索永远 0 命中。正确做法是先从模板**重建**
     （拼接相邻字符串字面量、把 `${…}` 换成该包 Config 的默认值）再判定。
   - **分段替换（`replacements`）的 `en` 必须与上游模板逐字一致，多一个字就静默失效。**
     失效症状不是「整段英文」而是**半中半英**：前半段命中翻成中文、后半段英文原样留下。
     2026-10-18 实测三处：`tool:subagent`/`tool:subagent_fork`（上游删掉
     `When only waiting for their results remains…` 整句）、`tools:sdk`（参数顺序反转成
     `code` 在前，且首段与程序内说明按 `function-body`/`repl` **各渲染一份**，必须两个
     分支都收录）。`tools:sdk` 由运行时渲染器（`ts-types.ts`/`py-types.ts`）生成，源码树里
     没有 `systemPrompt.section({name:'tools:sdk'})` 注册，判定要按渲染模板重建。
     同一次还修了 `tool:read`（上游把 `cat, sed, head, or tail` 收窄成 `cat`，守卫失配 →
     整段英文，译文也带着已删除的 sed/head/tail）与 `team:policy`（首句被截短，后半句
     使用时机约束已被上游删除，**译文同步删掉该句**——不能凭空保留官方已不存在的规则；
     已在 0.2.1 源码树内确认该约束没有搬到别处，唯一的硬门禁是运行时的
     `only the Team Lead can create teammates`，那是「谁能创建」不是「何时创建」）。

   **守卫长度要覆盖「官方独有后缀」，否则会盖掉第三方阴影段落。** `tool:read` 的守卫
   不能只取到破折号的 `Use the read tool — not shell commands like cat —`：hashline 开启
   `replaceBuiltinEdit` 时注册的同名阴影 `tool:read` 以
   `Use the ${readToolName} tool — not shell commands like cat — to inspect UTF-8 text files. …`
   开头，短片段会把第三方阴影也盖成官方译文。必须取官方全文
   （`… to inspect text files. Use offset and limit to continue reading large files.`）。
   同一条原则适用于所有 `match`：**第三方在 Agent 作用域注册的同名阴影段落不得被按名
   盖成官方译文**。

   **工具说明的特征片段是同一类失效，但排查入口不同。** `TOOL_MATCH` /
   `TOOL_FLAVOR_DESC_ZH.match` / `TOOL_DESC_REPLACEMENTS.match` 过期时不会有任何测试
   失败，症状是「某条工具说明整条英文」。2026-11-15 实测 9 条过期（`list_agents`、
   `wait_agent`、`list_subagent_models`、`schedule_create`/`list`/`edit`/`view`）
   与 2 条从未收录（`user_terminal_list`/`read`）。
   **核对真值必须用部署包，不能只用 release tag 的 checkout**：运行中的 DSH 把实现放在
   `resources/app.asar`，用约 20 行脚本解析 asar 头（偏移 12 处的 uint32 是 header JSON
   长度，`16 + jsonSize` 再按 4 字节对齐就是内容起点）即可逐个包读 `lib/*.js`；
   本轮实测 `dsh-v0.2.2-rc.3` 的 checkout 与部署包在 `tool:read`、`session_search`、
   `load_workspace_dependencies` 等文案上**已经不同**，只读 checkout 会得出「守卫仍然
   有效」的错误结论。
   运行时判定用 `/dsh-zh/api/diagnostics` 的 `localeSync`：`runs` 不增 = 改写器没进链
   （宿主换 assemble 实现或包装被顶掉）；`runs` 在增而 `englishTools` 非空 = 词典/守卫
   失配。第三方工具（`codex_*`、`mcp__*`）按设计始终英文，出现在该列表里属预期。

6. **核对段落覆盖（不是守卫是否有效，而是**表里根本没有这一项**）**——与第 5 步互补，漏的是
   另一种失败：守卫全绿、`npm test` 全绿，但某个官方段落从未被收录，于是一直整段英文。
   跑 `node temp/audit-section-coverage.mjs`：枚举部署版 `packages/` 里所有
   `systemPrompt.section({ name: 'X' })` 注册名（跳过 `tests/`、`fixtures/`），减去
   `model-locale.ts` 已覆盖的名字，剩下的就是「一定显示英文」的段落。
   注册形式是 `ctx.systemPrompt.section({ name, order: ctx.systemPrompt.getSectionOrder('X'), text })`，
   顺序位常量表在 `packages/core/system-prompt/src/index.ts` 的 `SECTION_ORDERS`。
   0.1.7 一次补了 `tool:pty`、`tool:lsp`、`tool:session-query`、`mcp-resource-servers`、
   `tool:structured_output` 五个。带**动态值**的段落（`mcp-resource-servers` 的服务器名 JSON 列表）
   用 `replacements` 分段替换，不要整段覆盖——整段覆盖会把运行时数据抹掉。
   2026-09-23 实测即此因：`team:policy`（Agent Teams 协作策略）此前被注释误记为
   「第三方 agent-teams 插件」而排除，导致 Agent Teams 会话的系统提示词整段英文；
   实际注册者是官方包 `@deepseek-ai/dsh-experimental-tool-agent-team`。
   **判定标准是「由谁注册」（`@deepseek-ai/*` 即官方），不是「包名里有没有 experimental」。**
   同一次还发现 `browser-use:stagehand-native` 与 `computer-use:cua-driver-native` 未覆盖
   （官方 experimental 包，当前 profile 未挂载，暂不收录）。
   2026-10-15（0.2.1-alpha.3）再次执行：新增覆盖 `tool:read` 段落改写（`cat, sed, head, or
   tail`）；`harness:source` / `app:web-surface` 变为**变体列表**（0.2.1 把路径 / URL 从
   段落搬进同名 context，旧段落形态仍可能被老会话持有）；审计脚本输出里
   `tool:subagent:depth` / `tool:subagent_fork:depth` 两个 context 名会被报为未覆盖，
   属预期——它们按内容正则（`DEPTH_RE`）分派，不按注册名。

7. **核对 contexts 的渲染链路（0.2.1 起的新失败模式）**：`assemble` 返回后对
   `assembly.contexts` 的改写**不再可靠**——`agent-loop` 在每次请求前调用
   `systemPrompt.refreshContext(assembly, …)`，按注册 provider 的原文重建 contexts，
   再交给 `renderContextSections` 渲染快照。判定方法：新会话首轮快照里 contexts
   仍是英文即此因（0.1.7 时代的 assemble 改写路径在 0.2.1 下静默失效）。
   同时注意快照新增的 context：`working-directory:current`（required）、`team:identity`
   （Agent Teams 会话）、`harness:source` / `app:web-surface` 的值形态。

   **翻译必须落在投影层，不是 pre-step（2026-10-27 实测澄清）**：
   `packages/core/agent-loop/src/agent.ts` 的 `step()` 遍历 `decision.messages` 时，
   遇到 `message.source.kind === 'runtime-context'` **只把它当「本步需要快照」的
   信号**（用于占位插入顺序），真正 `session.append` 的是
   `systemPrompt.refreshContext(assembly, …)` 重建后由
   `RuntimeContextProjection.project()`（`runtime-context.ts`）渲染的**新消息**。
   所以 pre-step 里改旧消息正文永远进不了历史——这是「头部译了、正文仍英文」
   的真正原因。现在实现为包装 agent 实例的 `runtimeContext.project`：
   **传入的 sections 与产出的消息一起中文化**。只翻产出是错的：
   0.2.2-rc.2 起 `project(sections)` 用实例内部的 `retained.sections`（上次 append
   落盘的 `source.sections`，已被 append 接缝翻成中文）与传入 sections 做
   `deepEqualJson` 比较，只翻产出会让两侧恒不等 → 每步追加一条快照、上下文膨胀。
   快照按 `\n\n` 分块匹配（`localizeSnapshotBody`：动态多行规则 → 逐行规则 →
   逐字表），`team:identity` 这类多行 context 不会被拆散。
   守护测试：`verify-cli.mjs` 的「投影包装」组断言正文/sections 都换中文，
   并断言**同一快照重复渲染不再追加**（比较基准已中文化）。

   **两种投影契约必须同时适配（issue #15 的教训）**：`project()` 的签名在
   `dsh-v0.2.2-rc.2`（commit `ce85be0a44` "frame runtime reminders…"）从双参
   `project(current, sections)` 改成单参 `project(sections)`。0.11.1 的包装器仍按
   双参形参解构，在单参宿主上 `Array.isArray(sections)` 与
   `typeof current === 'string'` 两条分支同时落空——**翻译整体失效**，而 append 接缝
   照样把落盘消息翻成中文，于是「比较基准英文、落盘中文」每步失配，每个 step 追加
   一条快照（实测 66 steps / 50 snapshots，见 issue #15）。现在按**实参形状**判定
   （首参是数组 = 单参契约，首参是字符串 = 旧双参契约），两种宿主都能翻；
   形状都识别不了时把该 agent 记入 `snapshotLocaleBlocked`，**快照整链路退回英文**
   （保持官方去重），并在首次遇到未知形状时 warn 一次。不要「跳过投影包装但继续翻
   append」——那正是每步一条的成因。
   验收（运行态真值）：本机在同一长会话上采样两次，修复前 66 steps / 50 snapshots，
   构建 + Host 换血后新增 31 步、快照数仍为 50；`/dsh-zh/api/diagnostics` 的
   `reload.count` 同时 +1。

   另一类漏网：**比本插件更外层注册的注入**。`time-context` 以 `prepend: true`
   注册，且在自己 `next()` 返回**之后**才追加 user 消息；preset 在 agent 创建时
   才挂载，因此它常晚于本插件、排在外层——本插件 `next()` 的 decision 里根本
   没有这条消息。这类注入由包装 `Session.append` 兜住（只处理
   `user/message` + 官方注入 kind，其余原样透传）。守护测试：`verify-cli.mjs`
   的「append 接缝」组。

8. **绝不把 `{{…}}` 写回 section/context（0.2.1 起会直接拒掉整个请求）**：
   `packages/core/system-prompt/src/index.ts` 的 `interpolate()` 对未注册变量是
   **抛错**（`unknown prompt variable "{{cwd}}" in section "…"`），`renderPrompt` 在
   请求准入前跑，所以一处未解析的占位符 = 该会话所有模型请求失败。0.2.1 只注册
   `provider` / `model`（`packages/core/agent-loop/src/index.ts:389-390`），
   **`{{cwd}}` 已被移除**，工作目录改由 working-directory 服务以 user-role context 提供。
   排查口诀：
   - **匹配键**里出现 `{{cwd}}` 是正常的——它的作用是认出部署里的英文原文，不进 prompt；
   - **写回值**里出现未注册占位符就是致命 bug。
   `model-locale.ts` 的 `deployment:persona-suffix` 分支属于后者，必须按
   `assembly.variables` 里 cwd 能否解析出**字符串**分流（无提供者或值为 `undefined`
   时清空该句）。注意 `interpolate()` 有三条失败路径，判据要一起挡：

   | 路径 | 触发条件 | 例子 |
   | --- | --- | --- |
   | `malformed` | 组名不合 `/^[a-z][a-z0-9_]*$/` | `{{Model}}`、`{{cwd-x}}`、`{{}}`、`{{ cwd }}`、`{{a{b}}` |
   | `unknown` | 名字合法但未注册 | `{{cwd}}`（0.2.1 常规部署） |
   | `no value` | 已注册但 provider 返回 `undefined` | 第三方注册了 `cwd` 却没给值 |

   只有「`{{` 后完全找不到 `}}`」按字面 prose 放行（如 `a {{ b`）。
   提示词注入（`chinese-prompt.ts`）承载**用户自定义文本**，同源风险更大：
   检测到会抛错的引用时把该 section 标 `interpolate: false`（官方为此场景提供的
   开关），文本原样保留；能解析的 `{{model}}` 维持默认插值。
   守护测试：`verify-cli.mjs` 断言「中文化后的 sections 不含未注册的 {{cwd}}」，
   以及注入文本各形态（未知/畸形/prose）的降级判定。该判据已与官方
   `renderPrompt` 逐例对拍（17 例 0 不一致）。
   判定方法：新会话首个请求直接报 `unknown prompt variable`，或把开关关掉就恢复正常。

- **注入段落点**（`chinese-prompt.ts`）：`zhPromptOrder`（-9999–9999，默认 `100`）与官方
  `SECTION_ORDERS` 同一坐标系。默认 `100` 落在 `deployment:persona-prefix`（order 0）之后、
  首个工具说明（`TOOL_BASH` 1000）之前。
  0.11.4 起注入改为**注册真实段**：`installChinesePrompt` 用
  `systemPrompt.section({ name: 'dsh-zh:language', order: state.order + 0.5, text: () => state.text,
  interpolate, retirement })`，由 `reconcilePromptSection` 在 `loader/volatile-update` 与
  `system-prompt/assemble` 入口收敛（开关/文本/目标/order/interpolate 变化才重挂，关闭即
  dispose）。理由：DSH 0.2.3 起模型请求的 system/message 来自 `assemble()` 内部生成的
  `systemUpdates()` 快照，装配返回后再改 `assembly.sections` 不会被采纳（旧实现「初始系统
  提示」静默失效的根因）；而只把段塞进瀑布也不产生注册语义——它不会随开关关闭被撤回，
  旧文本会留在会话里直到压缩。注册段天然获得排序、准入与**退役通知**。
  落点用 `order + 0.5` 的空隙：官方装配按 order、再按名称排序，+0.5 保证注入段落在目标
  官方档位之后、下一档之前，且不受名称排序影响（官方档位都是整数）；注册段自带 order，
  因此 0.11.3 的「官方段名 → SECTION_ORDERS 键名」反查表（`OFFICIAL_SECTION_ORDER_NAMES`
  与 `OFFICIAL_SECTION_ORDER_FALLBACK`）与手工下标 `resolveInsertIndex` 已删除——它们只对
  「装配返回后 splice」的旧实现有意义。
  `complete: true` persona（如 minimal preset）在瀑布之后用**瀑布前捕获的副本**恢复为唯一
  段，注册段同样被丢弃；需要在该组合注入时改用 `user` 目标。
  守护在 `verify-cli.mjs`：0.2.3 契约 stub 模拟 `section()` 注册/退役、`systemUpdates()`
  快照与 committed 去重，断言「注入段进入快照」「关闭后变成退役段且只退役一次」「同文本
  二次装配不重复追加」「complete persona 下被丢弃」；`verify-pairs.cjs` 断言注入实现里仍有
  `state.order + 0.5`、走 `section()`、且不再有反查表/手工下标。
  负数下界的理由：官方最小 order 是 `HARNESS_IDENTITY`（-1000），下界取 -9999 让用户
  能把注入段放到 system prompt 绝对最前；官方排序对 order 无下界假设，归一化只做钳制，
  因此放开下界不需要改落点算法。

- **surface 历史去重必须适配「Session 不再暴露 events」（issue #18，0.11.7）**：
  DSH 0.3.0（`dsh-v0.3.0-alpha.1` 起）的 `Session`（`packages/core/session-store/src/index.ts`）
  只有 TS private 的 `log`、`snapshotEvents()`、`eventAt(seq)` 等，没有 `events` 成员，类型包
  `@deepseek-ai/dsh-session` 的 `Session` 接口也没有。0.11.6 及更早用
  `Array.isArray(agent.session.events)` 守卫，恒为 false → `user` 目标的 surface 去重从不
  执行：`decision.messages` 只含本步新 claim 的消息，看不到历史注入，于是每个
  `agent/pre-step`（同回合工具调用后的续步、之后每个用户回合）都再插一条 notice。
  现在按 `session.events`（旧）→ `session.snapshotEvents()`（当前）→ `session.log`（回退）
  取历史；`snapshotEvents()` 默认返回从 seq 0 起的完整冻结数组（`data-array.ts` 的
  `events.slice(fromSeq, toSeqExclusive)`），数组下标即 seq，与 `surface.nodes` 的 seq
  一一对应，故 `history[seq]` 成立。同源的 `model-locale.ts` `sessionStarted()`（`regimeOf`
  老会话判定）也读 `session.events`，同样改为三级来源；三个来源都取不到时沿用旧行为
  （按未开始 → zh 处理，避免改动只 mock 了 `append` 的既有测试契约）。
  回归在 `verify-cli.mjs`：新增 rc.4 Session 形状（无 `events`、有 `snapshotEvents()`/`log`）
  的三步 mock——首步注入 1 条，工具续步与下一个用户回合都不重复，压缩移出 surface 后
  重新注入，旧 `events` 形状与 `log` 回退保持有效；并直接断言 `regimeOf` 对 rc.4 形状
  新/老会话的 zh/en 判定与老会话不重新中文化。**此前回归全用 `events: []` 形状的 mock，
  所以一直没暴露这条回归——写 Session mock 时必须按当前 DSH 版本真实的 Session 形状。**

#### DSH 0.4.0-alpha.1 复扫与迁移（2026-12-24）

- **删除失效覆盖**：上游 zh 词典已无 `settings.models.keyPlaceholderNative`、`modelMaxTokens` 与整个 `settings.pluginInventory` 命名空间（3 键）→ `zh-dict.ts` 与 `verify-pairs` 期望同步删除。
- **工具/段落下线**：workflow、ralph、cordis_inspect_list/query、spawn_teammate、create_worktree、working_directory 已不在 0.4.0 工具目录 → 删除其 `TOOL_DESC_ZH`/`TOOL_MATCH` 条目与 `tool:ralph`/`tool:workflow`/`tool:structured_output` 三条 `SECTION_ZH` 规则；`im_reply` 的匹配特征随上游改成 `... quoting a message ...`。
- **新增/改写**：standard 预设新增 `behavior:progress-updates` → 补 `SECTION_ZH` 规则；`TEAM_POLICY` 改用标准 subagent 工具 → 双语同步；PTC `tools:sdk` 0.4.0 改为 TypeScript-only 新模板（首段两种 programFormat + 合并后的 Inside the program + 逐工具小标题）→ 重写 `SDK_SECTION_REPLACEMENTS`。
- **CUA 两变体重译与哈希守卫**：`computer-use:dsh-cua` 的 Windows 0.4.0 渲染文本分「系统输入可用 / 被禁用」两变体（干扰等级首句、审批段、鼠标键盘签名、SendInput 说明、等待间隔不同）。`prompt-zh-extra.ts` 提供 `CUA_SECTION_ZH_040_ENABLED` / `CUA_SECTION_ZH_040_DISABLED` 与含整段英文 SHA-256 的 `CUA_SECTION_ZH_040_VARIANTS`；`model-locale.ts` 的 `SectionRule` 新增 `{ variants }` 形态，按 CRLF→LF 归一后的全文哈希选译文，上游改一字即落空保留英文，不会遮住新规则。真实英文夹具在 `src/test-fixtures/cua-windows-040-{enabled,disabled}.txt`；`verify-cli` 验证两变体译文、禁用变体不出现 `useSystemInput`、改一字后保留英文。
- **Workspace v3**：`session-delete.ts` 的恢复归组原读 `Workspace.path`（已移除）→ 改为 `resolveByPath` → `environments.mainDirectory` → 旧 `path` 回退，并在 `verify-cli` 加 0.4.0 形状回归。
- **真实会话覆盖审计**：`session-7549cfe4-7977-426c-879c-41897c62aa90` 的初始提示词 29 段中 28 段含中文，唯一整段英文是 CUA（18,281 字符）；59 个工具顶层 description 全部含中文。补齐后用修复后的模拟快照复跑根级 `scripts/audit-zh-prompt-coverage.mjs` → 29/29 段、59/59 工具、退出 0。升级硬性步骤与抓法见工作区 `docs/zh-prompt-coverage.md`（根仓库文档；本仓库只记实现与验证结果）。
- **验证**：`npm run typecheck`、`npm test` 四组全绿（verify-pairs 552、verify-archive 293、verify-cli 849、verify-hotmount 20）；门禁正负向见根 `docs/upgrade-dsh-040.md`。运行态 GUI 与新会话提示词复验未验（需用户重启后补跑）。

#### DSH 0.4.1-alpha.1 复扫与迁移（2026-12-30）

- **P0 根治热重载/重启后中文会话弹英文替换块**：`model-locale.ts` 的 `regimes` 迁至 `globalThis[Symbol.for('deepseek-harness-zh_pro.model-locale-regimes')]` 跨热重载保留；冷重启恢复已有会话时扫描历史 `system/message` 的中文指纹，已中文化过的会话恢复 `'zh'` 而非被误判为老英文会话。
- **P0 `run_code` 完整 `scoped-repl` 规则翻译**：0.4.1 将默认模式切换为智能体模式（`ptc`）并收敛为 `scoped-repl`，`run_code` 从整段硬覆盖迁至 `TOOL_DESC_REPLACEMENTS` 分段精确替换，完整保留并翻译全部 2KB REPL/严格模式/变量复制/目录/本地与远端沙箱升级规则。
- **P0 `computer-use:dsh-cua` 渐进披露适配**：`CUA_SECTION_ZH_041_VARIANTS` 覆盖 0.4.1 默认渐进披露的 4 种短引流文案（逐字全等匹配）及非渐进披露 Windows 长文（含 `## 平台规则` 新布局的精确 SHA-256，保留 0.4.0 兼容）。
- **P1 提示词/上下文/工具说明同步**：修复 `session_search`/`session_event_search` 特征失配与 `subagent_fork` 0.4.1 新首段半中半英残片，补齐 `cua` 原始绑定工具译文、`timeline:planning` 与 `timeline:state` 子代理 worker 版、`subagent:delegation` 5 句新原文，按 0.4.1 全文更新 `tool:pty-panel`（交还控制权 3 句）、`ui:deliverable-file-references`（绝对路径 + 尖括号）及 `user_terminal_list`/`plugin_manager`/`present`/`cua_run_code`。
- **P1 客户端词典与 Cordis API 对齐**：删除 `zh-dict.ts` 死键 `settings.agentPreset.presetPtcName` / `presetCordisDescription` 与 6 个上游已吸收空转键，新增 `autoReview['auto.confirm.cost']`；`hot-mount.ts` 与 `hot-reload.ts` 优先调用 `ctx.use()`/`registry.use()`（兼容回退 `plugin()`），修复 `hot-reload.ts` 读取 `oldFiber.rawConfig ?? oldFiber.config ?? oldFiber._config`。
- **门禁与审计**：`engines.dsh` 抬至 `>=0.4.1-alpha.1 <0.5.0-0`（0.11.9）；真实 0.4.1 新会话快照覆盖审计与门禁正负向结果见根 `docs/upgrade-dsh-041.md`。
- **2026-12-31 补充：`tools:sdk` 逐工具块中文化**：用户报告系统提示词仍有大量英文；定位为 PTC 模式唯一工具声明 `tools:sdk` 只翻了固定说明模板，64 个工具的 description 段落与 200 条参数 JSDoc 注释仍为英文（87,192 字符中中文占比仅 1.9%）。新增 `prompt-zh-sdk-params.ts`（200 条精确匹配词典）与 `localizeSdkToolBlocks`，把 `localizeTools` 的翻译逻辑抽成共用助手 `localizeToolDescription` 并补 `codex_quota` 译文；根级 `scripts/audit-zh-prompt-coverage.mjs` 新增 `tools:sdk` 逐工具 description/参数 JSDoc 审计；`verify-cli` 新增真实 0.4.1 `glob` 工具块夹具、注释结束符转义断言与改版/未收录工具负向断言（916→927 项）。修复后真实会话快照审计：31/31 段、64/64 工具块 description、224/224 条参数 JSDoc 含中文，退出 0。

## DOM 文本层

词典无法覆盖主机下发名称和组件字面量，因此 `lib/client.js` 对有限清单执行 DOM 增强。
文本匹配顺序固定为：

1. 整段精确映射；
2. 整段动态正则；
3. 按换行和 ` · ` 分段后逐段匹配。

整段不匹配时不得做任意片段替换，避免修改对话正文。普通 MutationObserver 回调只处理新增或
变化根；设置和语言变化才全量重放。改写前断开观察器，完成后重新连接，防止递归。

反向表用于切换英文时恢复原文。译文应尽量唯一；确需共用时，反向恢复由第一个定义者决定。
新增映射前必须核对部署版原文，并同步更新 `verify-pairs.cjs`。

## React 重渲染与外来 DOM 节点（思考和折叠等注入型增强）

在 React 管理的 DOM 里注入自定义节点或属性时，几点实测经验：

- **控制按钮不要注入正文元素内部，也不要依赖 `textContent` 改写实现折叠**：按钮文字会被算进
  正文行数；而 React 对渲染出的文本节点持引用，`textContent = ...` 赋值会删除该节点、换上新节点，
  React 后续流式更新只把新文本写到它持有的旧引用上（`nodeValue` 更新）——旧节点已脱离 DOM，新内容
  永不出现，页面冻结、MutationObserver 也不再收到变化，插件连感知流式进展都做不到。折叠改用
  **CSS 裁剪**：正文全文保持不动，`max-height + overflow:hidden + scrollTop` 底/顶对齐显示最后/前
  N 行（行高用 `getComputedStyle` 探测，流式每帧把 scrollTop 对齐到底部）。自定义按钮作为正文的
  **相邻兄弟**注入并打上标记属性，正文扫描时跳过它。
- **正文识别要按结构判据，不要枚举属性名**：思考正文是 `[data-open]`（DisclosureRow 根）下
  第一个「非表头、非本插件注入」的元素。上游 2026-10-08（`1f87f2561d`）在 `[data-open]` 与
  `[data-disclosure-row]` 之间插入了 `data-disclosure-header` 包裹层（ReasoningRow 借它把表头
  做成 sticky），当时只排除 `data-disclosure-row`，于是**表头被当成正文**：表头行数恒为 1，
  永远不超过上限 → 折叠、滚动条、「再展开」按钮全部消失（真实症状：思考会自动展开，但没有滚动条）。
  现在表头判据是「自身带 `data-disclosure-row`/`data-disclosure-header`，**或子树内含披露行**」，
  上游再套一层匿名包裹层也不会复发。上游 DOM 契约见 `packages/client/ui-primitives/src/DisclosureRow.tsx`
  与 `ui-chat/src/client/chat/ReasoningRow.tsx`；回归在 `verify-pairs.cts` 的「新版 DisclosureRow 结构」
  与「嵌套表头包裹层」两组。
- **React 条件渲染会卸载正文元素**：思考块的展开/收起是 `{open && children}`，收起时正文元素连同
  挂在它身上的自定义属性一起销毁。需要跨折叠/展开保留的状态（如「用户已点展开全部」）要放在
  **不会被卸载的祖先节点**上（如思考块根节点 `data-variant="think"`），而不是正文元素。
- **外来节点不受 React 管理，会残留堆积**：正文被重挂后，插件持有的旧节点引用丢失，而旧的注入按钮
  作为兄弟节点留在 DOM，逐帧堆叠。清理只针对**孤儿节点**（与当前正文不相邻的按钮/实时行），且清理
  必须放在「正文是否仍存在」的判断之前——收起时正文已卸载（body 为 null）也要能清掉残留。
- **流式期间不要重建可点击按钮**：MutationObserver 每帧都会触发 pass，若 pass 里删除旧按钮再新建，
  mousedown 与 mouseup 之间按钮元素被替换，浏览器不派发 click（按下/抬起目标不一致），表现为「点击
  无反应」。按钮元素应**复用**：与正文相邻且仍在容器内时保留原元素、只更新文案；仅当按钮成为孤儿
  （正文重挂）或需要移除时才重建/删除。
- **滚动模式的「跟随底部」要在 scroll 事件里判定而非猜测**：流式期间程序设置 `scrollTop` 也会触发
  scroll 事件，不能靠「发生过滚动」判断用户意图。以位置为准：`scrollTop + clientHeight >= scrollHeight - 4`
  视为在底部（继续跟随），否则视为用户上滚（暂停跟随）；程序滚动到底部自然恢复跟随。监听挂在正文
  元素上、幂等绑定（标记属性），清除折叠样式时移除。
- **实时行按折叠方向取舍**：「最新 N 行」方向正文已滚动跟随最新内容，实时行冗余应去掉；「最早 N 行」
  方向正文固定在开头，实时行是唯一能看到新输出的地方，应保留。
- **滚动模式的方向决定初始位置与跟随策略**：最新 N 行初始在底部、流式跟随（上滚暂停、回底恢复）；
  最早 N 行只在「首次折叠或方向切换」时定位到顶部，之后位置完全交给用户滚动——每帧 pass 不得重置
  滚动位置，否则用户一滚就被拉回。用正文状态里的 `from` 与当前方向比较来判断是否重置。
- **observer 回调处理行内变化必须向上定位宿主**：回调里只扫 `record.target` 的**子树**时，
  发生在注入容器内部的变化（如会话行 slot 里出现/移除状态图标）永远扫不到宿主行——启动
  全量 pass 能注入、动态变化全部失效（2026-08-29 会话多选真实 GUI 验收发现）。回调
  必须对 target 做 `closest(宿主选择器)` 向上找行再扫描；同时 pass 要处理「扫描根自身匹配
  选择器」的情况（`matches` 检查），新增单节点直接传入时才不漏。

统计、提示词提供方隐藏和自动展开思考都是独立 DOM 效果，关闭开关和 Fiber
卸载时必须分别清理，不能依赖“中文补全”总开关代替。除「中文补全」和提示词提供方隐藏
外，其余 DOM 效果与界面语言无关：中文/英文界面都按各自开关生效；只有中文补全的文本
改写和提示词提供方隐藏随 `activeIsZh()` 门控，切换英文时按反向表还原文本改写。

## 设置页可收缩卡片与表单列对齐

- **复刻官方插件卡**：设置 → 插件的收缩卡片在 `packages/client/ui-settings-plugins` 的
  `PluginCard.tsx/.module.css`（本仓库无法 import 它，按样式复刻）：12px 圆角 +
  `--dsw-alias-border-l2` 边框 + `--dsw-alias-bg-layer-3` 背景，头部是名称(15/600)压
  描述(13)的两行按钮 + 14px 下箭头 chevron（展开 rotate 180°，160ms 过渡），展开态
  背景/边框加深，body 由 `border-top` 分隔并左右缩进 16px。图标用内联 SVG 复刻
  `IconChevronDownOutline14`，不引入官方包依赖。
- **纵向容器里的三个 flex 陷阱**（都真实踩过）：
  1. 行样式 `flex: 1 1 180px` 原为横向行设计，放进 `flex-direction: column` 容器后
     `flex-basis` 变成**强制高度**（说明行被撑出 180px 空白）——column 子项必须
     显式 `flex: '0 0 auto'` 或 `0 1 auto`；
  2. 文本输入框有浏览器按 `size` 属性给的内在最小宽度（约 170px+），会压过
     `flex-basis`——两行要对齐时输入框必须显式 `min-width: 0; box-sizing: border-box`；
  3. 文本列与输入框逐像素对齐：文本列用与输入框相同的 flex/padding，并补
     `border: 1px solid transparent` 抵消输入框边框厚度。
- **布局错乱优先怀疑嵌套层级**：手工拼 `React.createElement` 的多层括号一旦错位，
  语法仍可能通过（外层借到闭合），元素却渲染到目标容器**外面**（丢失卡片背景与
  body 缩进，表现为整块错位）。排查：TypeScript `createSourceFile().parseDiagnostics`
  隔离解析可疑块；最终以无头浏览器实测为准（见根 `docs/validation.md` 布局实测）。
- **多行编辑在 CRLF 源文件上优先用脚本行级替换**（pwsh `ReadAllLines` + 定位 +
  `WriteAllLines`），锚点按精确缩进与行尾核对；每步立即 `tsc -p tsconfig.client.json
  --noEmit` 验证，不要攒到最后。
- **轮询间隔可配置的功能用 setTimeout 自循环**：每轮从设置读最新间隔再排下一轮，
  改「刷新间隔」即时生效，无需重建 Fiber/定时器。
- **在既有 createElement 参数列表里插入兄弟行，先核对括号层级**：分组容器里最后一行的
  末尾往往同时闭合了行与容器（`... true))`），把新行插到这之后就成了容器的**兄弟**——
  typecheck 与 build 都不报错，渲染位置却错（2026-08-29 会话多选开关渲染成设置卡片上的
  裸行、分组里看不到）。插入后必须以真实渲染层级验收（打开设置页查 DOM 祖先链），
  不能以编译通过代替。

## 设置与 React store

本地增强设置使用稳定 localStorage 键和不可变快照。`useSyncExternalStore` 要求状态变化后
`getSnapshot()` 返回新引用，否则 React 可能跳过渲染。

提示词设置通过 `configForms.get('dsh-zh')`（入口 id = profile 行 id，DSH 0.1.7+）绑定。
scope 对象引用稳定，
因此 store 对外暴露 `{ scope, snapshot }` 绑定对象，并在 scope 通知时替换整个对象。
文本编辑使用本地草稿和 600ms 防抖，组件卸载时清理定时器。

API 网关只允许网页访问硬编码命名空间和 configurable provider 目录。仅导出
Config 不足以暴露 `dsh-zh`；主机还要用固定 provider 键 `zh-prompt` 注册
`settingsNs: 'dsh-zh'`（0.1.7 起即行 id）。热重载后先查重再注册，避免 `DUPLICATE_DIRECTORY`。该注册会在
Models 设置页产生内部目录行，中文界面由受限 DOM 映射隐藏，但目录本身必须保留。

## 客户端服务接入（自动归档等跨服务功能）

- 自动归档与归档视图使用官方 `sessions`、`workspaces`、`configForms`、`locale`、`slots` 服务；名称以运行版 `ui-conversation` 等插件的契约为准。
- `sessions.list` / `workspaces.list` 的订阅建立后要立即按当前快照刷新一次归档视图，否则插件加载时已存在的会话不会进入首次计算。
- `ZH_AUTO_ARCHIVE_DAYS_DEFAULT` 等跨端默认值必须在 Client 构建输入中显式维护并由测试校对；误引用 Host 常量会使整个经典 bundle apply 失败。
- **`sessions.list` 快照没有 `current` 字段**（运行版 `SessionListState` 只有 `ids / byId / phase / projectionsBySession`）。判断「当前选中会话」只能读官方导航的 localStorage 持久化键 `dsh.sessions.current`（形如 `{"sessionId":"session-…"}`）；不要按快照字段写判定，否则条件恒为假、功能静默永不执行（2026-11-26 自动归档失效的直接原因）。
- 自动归档是**全量扫描**：遍历 `list.ids`，用 `autoArchiveCandidates` 纯函数筛选（超期 + 未归档 + 未置顶 + 不在跳过集合 + 非当前/运行中/空白/子代理），再按 4 个一批串行调用 `workspaces.archiveSession`。判定用 `phase === 'ready'` 兜底：列表未拉回时不能把「没数据」当作「都已超期」。
- 自动归档**每天最多清理一次，唯一触发点是「新会话」空白界面，且没有任何定时器**：`lastRunAt` 持久化在 localStorage（`deepseek-harness-zh_pro:autoArchiveLastRun`），只有本地日期变化（`autoArchiveDayKey`）才允许再次清理。`sessions.list` 的订阅回调 1 秒节流，只检测选中会话的 blank 上升沿；`workspaces.list` 的订阅只做「取消归档」记账。**不要**给自动归档加 setInterval、visibilitychange、页面加载或列表变化扫描：这些触发会让它在每次对话与流式输出时反复执行。设置页保存新天数时会清掉当日标记并立即清理一次（显式操作例外）。
- 自动删除旧归档与自动归档共用同一次清理：`collectCleanupPlan` 同时算出 `archive`（未归档超期）与 `remove`（已归档且 `updatedAt` 超期、有日志、非运行中/子代理，纯函数 `autoDeleteCandidates`），`runCleanupPlan` 先分批归档再逐条删除。删除复用主机 `/dsh-zh/api/session.delete`（日志进系统回收站、账本席位移除），成功后刷新 `sessions`/`workspaces`。归档集合里无日志的死 id 不在 `list.byId` 中，天然不会成为删除候选。
- 手动取消归档的会话记入 localStorage `deepseek-harness-zh_pro:autoArchiveSkip`（`{id, at}`，90 天过期、上限 500 条）：通过对比前后两次 `archivedSessionIds` 快照识别「从归档集合消失」的 id。没有这层记账时，下一轮扫描会把用户刚取消归档的会话立刻重新归档。
- 归档候选筛选抽成纯函数并挂在 `exports.autoArchive`（`src/scripts/build-client.mts` 的工厂尾部）上，由 `verify-archive.cjs` 覆盖各条排除规则。

## 会话列表多选与归档视图（注入行交互与全选的实现要点）

归档视图把归档行以纯 DOM 容器注入官方列表，而会话多选（`session-batch.ts`）的扫描器
只认官方行选择器 `div[class*="sessionRow"][role="treeitem"]`，**不会覆盖自建的归档行**
（归档行是 `[data-dsh-zh-archive-row]`）。让归档行接入多选/批量/全选时几个实测模式：

- **注入行各自负责自己的复选框**：归档行在 `renderSectionContent` 渲染时按与官方行
  相同的 `data-dsh-zh-batch-check` 标记注入 `input[type=checkbox]`，勾选直接读写
  `session-batch.ts` 的模块级多选状态（`batchSelection` / `toggleBatchSelection` 等；
  客户端片段拼接进同一 factory 作用域，跨文件直调属既定模式），正常列表与归档视图
  共享同一份多选。
- **复选框显示规则必须独立锚点**：batch 样式只覆盖官方 `span[class*="slot"]` 的 hover
  （`span[class*="slot"]:hover > input[...]`）；归档行的 slot 是
  `[data-dsh-zh-archive-slot]`，要补自己的 `:hover > input[...]` 与 `:checked` 常显规则。
- **批量语义随上下文翻转**：同一份多选，正常列表菜单是「批量删除 / 批量归档」，
  归档行菜单则是「批量删除 / **批量取消归档**」（已归档会话再归档无意义，恢复才有
  意义）；两种删除入口都跟随「会话删除按钮」开关，文案与顺序以行菜单为基础追加。
- **全选按钮的可勾选集合以「行内存在复选框」为判据**（与展示一致：运行中/待交互/
  完成未读/blank 等行没有复选框即排除），并**按当前视图取行**：归档视图开着只扫
  `[data-dsh-zh-archive-row]`，否则只扫官方 sessionRow；点击一次全选、再点一次取消
  （全部已勾选→全部取消），按钮 active 高亮 = 该工作区全部可勾选均已选中。工作区
  行的按钮顺序是全选 → 查看归档 → 新建会话（全选插在归档之前）。
- **settingsStore 同步通知 + listener 抛错会中断后续**：`settingsStore.set` 同步遍历
  全部 listener，前面一个抛错、后面的重建就不跑，表现为「开关变了但归档行没重建」。
  归档视图的设置订阅把按钮注入包在 try/catch 里，再清 `sectionRenderKey` 强制重建
  ——按钮注入失败不阻断行重建。
- **取消归档要盖住「写入→回灌」窗口**：官方归档集合写与客户端快照之间有一段
  窗口。**官方客户端 API 是首选通道**：`workspaces.unarchiveSession` 走官方 RPC，
  并在 resolve 时把返回的完整归档集合 install 进客户端快照
  （workspace-controller client model 的 `installArchived`）；插件自己的
  `/dsh-zh/api/session.unarchive` 只在官方 API 缺席（旧版宿主）时回退。
  `unarchiveRemote` 把两条通道归一成 `Promise<{ ok, message }>`（官方 API 的
  失败是 reject、路由的失败是 `ok:false`，两种都收敛成同一形状）。
  注意 `sessions/workspaces.refresh` 在真实客户端服务上**并不存在**
  （`IWorkspaces` 只公开 list/create/rename/…，`ISessions` 只公开 retain/binding/…），
  那些 `typeof x.refresh === 'function'` 调用一律落空。
- **取消归档的两条状态各管一段，缺一不可**：`unarchivedIds` 记账负责「写入已发出、
  快照尚未更新」窗口内的**即时**隐藏（此刻 `archivedSessionIds` 仍含该 id，
  `archivedRowsOf` 分支会把行加回来——只剔 `orderedIds` 表现为「点了取消归档没
  反应」）；`dropRow`（剔 `orderedIds`）负责快照更新**之后**的隐藏。两者都只在
  确认成功后提交，失败即撤销并提示，不制造「行消失但会话没回来」的假成功
  （2026-09 审计 D3 同类）。记账由 `renderSectionContent` 自愈清理：id 一旦从
  权威归档集合消失即剔除，因此不会长期遮蔽同一 id 的后续重新归档。行点击
  「查看」（`unarchiveThen`）不走记账，那条路径的既定语义是已打开的行原位保留。
- **批量项集合随多选构成变化**（`batchSelectionArchiveKind`，定义在
  `session-batch.ts`、被 `session-menu.ts` 与 `archive-view.ts` 共用）：全部未归档
  → 归档方向项是「批量归档」；全部已归档 → 反转为「批量取消归档」；**两类混选 →
  只有「批量删除」**（归档/取消归档都只对一半选中项成立，提供任一项都会误导）。
  官方 API 缺席时批量取消归档回退插件路由。
- **「删除会话」的菜单锚点要认两组文案**：普通会话行是「归档会话」/Archive session，
  官方「显示已归档」视图的归档行是「取消归档」/Unarchive session
  （`SESSION_MENU_UNARCHIVE_MARKS`）。只认前者会让已归档会话拿不到删除入口——
  官方明确不做删除，这是唯一盲区。同时必须**跳过插件自建的归档菜单**
  （`data-dsh-zh-archive-menu`）：它也是 `div[role="menu"]`、自带取消归档文案与
  自己的删除项，不跳过会注入出重复的「删除会话」。
- **已删除会话行要在官方列表与搜索里一并隐藏**（`session-menu.ts` 的
  `runDeletedRowPass`）。官方归档集合**只作用于「隐藏已归档」一个视图**：视图切到
  「全部对话（显示已归档）」或「仅显示已归档」时，删除驻留会话时被加进归档集合的
  那条会作为灰色归档行重新出现（账本席位已随删除移除，因此落进「未分组」桶），
  官方内容搜索也会按会话汇总把它列出来（2026-09-25 真实 GUI 实测三处）。实现要点：
  - **打标记 + 样式隐藏，绝不摘除节点**：这些行由 React 托管，外部 `removeChild`
    会让下一次 reconcile 找不到节点；`display:none` 后行的父级 span 自然塌陷为
    0 高，列表不留空位（真实页面实测 32px → 0）。
  - **样式挂属性选择器，不写内联 `style.display`**：archive-view 的视图切换
    （`hideWorkspaceSessions` / `restoreHiddenSessions`）也读写同一批行的 inline
    display，共用会让两边互相覆盖。
  - **id 只从两个稳定来源取**：`data-row-key="session:<id>"`（官方 `Rows.tsx` 输出）
    与 fiber 链上的 `node.id`（会话行）/ `result.id`（搜索结果行）。**不要用标题
    匹配兜底**——重名标题会指错行。
  - **空分组要自己收拾**：官方「仅显示已归档」视图只丢掉「没有归档成员」的分组，
    一个分组若只剩被删会话，它会照常渲染出标题。分组容器的定义是「其父级正是官方
    滚动容器 `role=tree` 的那一层」；收拾时若分组里还有**可见**会话行（或挂着插件
    自建的 `[data-dsh-zh-archive-section]`）就不能整体隐藏。
  - **集合为空时零副作用**：`deletedSessionIds` 为空即撤掉全部标记与样式标签，
    没删过会话的界面与官方完全一致（`verify-archive.cjs` 的 11g 段钉住这一点，
    它同时解释了为什么「归档样式计数」类断言要按 `data-plugin-css` 过滤）。
  - **observer 批次要有短路**：`runDeletedRowPass(node)` 先做一次
    `matches`/`querySelector(DELETED_ROW_SELECTOR)` 快速判定，子树里没有官方行就
    直接返回——聊天流式输出期间 observer 批次极多，全量 DOM 查询会拖慢页面。
  - **增量跳过靠版本号**：行上的 `data-dsh-zh-deleted-checked="<集合版本>|<id>"`
    记录上次判定依据；版本与 id 都没变就跳过该行（fiber 遍历不便宜）。
- **菜单锚点只读 `span[class*=itemLabel]`，绝不读按钮整段 `textContent`**：官方
  菜单项在文案之外还有图标 span 与（2026-09 起）`span[aria-hidden=true]` 的快捷键
  徽标（`<kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>A</kbd>`），整段 `textContent` 是
  「归档会话Ctrl+Alt+A」——等值匹配会**全部失配、在 `if (anchor === null) return`
  处静默退出**，表现为「删除项与批量项全部消失、无任何报错」。取不到 itemLabel
  时退回「遍历子节点、跳过 `aria-hidden="true"` 子树」以兼容旧版结构。
  同理 `buildMenuItem` 用**语义类名**（`itemLabel`/`itemIcon`）定位，不要用
  `span:first/last-child`（新结构下 `last-child` 是徽标）；注入项要摘掉克隆来的
  徽标并清 `aria-keyshortcuts`。详见 `troubleshooting.md` 同名章节。
- **注入项图标走官方 sprite 引用，不用 emoji**：官方 itemIcon 内是
  `<span data-slot="contextMenu.icon"><svg data-icon=...><use href="#dsw-icon-...">`，
  引用 ui-theme 挂在 `document.body` 的图标 sprite（`svg[data-dsh-icon-sprite]`）
  里的 `<symbol>`。`session-menu.ts` 的 `makeSpriteIconSvg(glyph)` 按官方同构结构
  生成（删除/批量删除用 `trash`、批量归档用 `archive`、批量取消归档用
  `unarchive`，统一 `dsw-icon-<glyph>-outline-regular`、20px），描边走
  currentColor，危险项随按钮变红，主题替换的 artwork 自动生效。拿不到 DOM
  命名空间工厂（受限环境）时退化为无图标。**自建归档菜单**（archive-view）的
  图标是内嵌 path 的 `makeOfficialIcon`（该菜单全部图标同机制），trash 以官方
  `IconTrashOutlineRegular` 的 stroke artwork 数据加入 `ARCHIVE_ICONS`
  （`makeOfficialIcon` 因此支持 `stroke: true` 的 path）。
- **摘徽标必须排除 `itemIcon` 本身**（2026-11-13 真实 GUI bug）：官方图标容器
  就是 `span[class*=itemIcon][aria-hidden="true"]`（`aria-hidden` 是读屏装饰
  标记）。按 `span[aria-hidden="true"]` 无差别摘除会把**整个图标容器连根删掉**，
  于是装进去的图标/emoji 一律显示不出来——现象是「插件加的菜单项永远没有图标」，
  与语言、主题、构建新旧全部无关，重启也不解决。摘徽标时要跳过 `itemIcon`
  及其后代（`badge === itemIcon` / `itemIcon.contains(badge)`）。
  对应地，**测试夹具的 icon span 必须带 `aria-hidden="true"`**，否则这条 bug
  测不出来（夹具里 icon 没有该属性 → 摘不到 → 假绿）。
- **菜单内容被 React 重建后要能补注入**（2026-11-13 真实 GUI bug）：会话菜单里有
  子菜单触发器（「在应用中打开」，`aria-haspopup="menu"`），指针移上去官方会
  重渲染菜单内容（surface 上的 `--dsh-menu-replace` 就是这次替换动画），React
  重建 children 会把注入的原生节点摘掉，而 **menu 元素与其上的
  `data-dsh-zh-delete-session` 标记都还在** → 「标记还在所以永不补注入」→
  删除/批量项就此消失（表现为「鼠标移到子菜单项上，我们加的项没了」）。
  两个支撑点缺一不可：① `injectIntoMenu` 的已标记守卫要叠加**注入项存活判定**
  （`button[data-dsh-zh-delete-session]` / `button[data-dsh-zh-batch-menuitem]`
  都不在就清标记重注入）；② observer 必须处理 **`removedNodes`**（只看
  `addedNodes` 抓不到「被摘掉」这件事），从 `record.target` 向上
  `closest('div[role="menu"]')` 定位所属菜单后补注入。重注入前先清掉本菜单内
  残留的旧注入项（移除整个 itemWrap，不留空 wrap），否则会叠加成两份。
  安全性由锚点匹配保证：子菜单内容里没有「归档会话」/「取消归档」，重注入
  在其上必然落空返回，不会把删除项塞进子菜单。
- **归档行标题/时间用 caption 灰**：对齐官方 `Rows.module.css`
  `.sessionRow.archived .title/.time` 的 `--dsw-alias-label-caption`（官方特意选
  caption 而非 dimmed，后者在侧栏底色上过淡）。
- **归档菜单卡片样式**：`--dsw-specific-menu` 是 0.58 alpha 的半透明面，官方靠
  `var(--dsw-menu-backdrop-filter)`（blur(40px) saturate(150%)）糊成毛玻璃浮层；
  只取底色不加模糊时菜单下方内容直接透出（表现为菜单发灰、叠字）。官方高层级表面
  一律 `border: 0`，描边走 `box-shadow` 里的 `--dsw-elevation-stroke`（菜单面把
  `--dsw-elevation-stroke-color` 重绑为最浅的 `--dsw-alias-border-l1`），投影用
  `--dsw-elevation-prominent`。

### 主题令牌纪律（issue #10 的教训）

客户端增强是手写 DOM + 内联样式，颜色只能引用 DSH 主题令牌。**写错令牌名不会报错**：
CSS 把 `var(--dsw-不存在, #fff)` 静默替换成回退值，于是浅色主题下一切正常、深色主题下
底色停在浅色而文字令牌正常解析成浅色 → **白底白字**。issue #10 正是如此：
`--dsw-alias-surface-primary` 在 DSH 主题里**一个定义都没有**（全 checkout 零命中），
却被用在三处确认框底色上。

**底色与前景必须成对取自主题，且都不得是裸色值**：

| 用途 | 底色 | 前景 | 官方出处 |
| --- | --- | --- | --- |
| 弹窗/确认框 | `--dsw-alias-bg-layer-2` | `--dsw-alias-label-primary` | `ui-primitives/Modal.module.css` `.dialog` |
| 弹窗投影 | `--dsw-elevation-prominent` | — | 同上（高层级表面 `border: 0`，描边画在投影里） |
| 输入框/下拉 | `--dsw-alias-bg-layer-3` | `--dsw-alias-label-primary` | `ui-primitives/settings-form/fields.module.css` `.input`、`PluginManagerPage` |
| 开关轨道/旋钮 | `--dsw-alias-brand-primary` | `--dsw-alias-label-primary-foreground` | `ui-primitives/Switch.module.css` |
| 遮罩 | `--dsw-alias-bg-mask-1` | — | `ui-primitives/Modal.module.css` `.mask::after` |
| 危险主按钮 | `--dsw-alias-state-error-primary` | `--dsw-alias-label-primary-foreground` | 官方「主按钮重绑」写法（`PluginManagerPage.module.css`） |
| 普通主按钮 | `--dsw-alias-state-business-primary` | `--dsw-alias-label-primary-foreground` | 同上 |

注意 `--dsw-alias-label-primary-inverted` **不是**通用前景色：它在浅色主题是白、深色
主题是深色（`bluish-800`），只适合 `--dsw-alias-button-contrast-fill` 那类对比面；
主按钮前景要用 `--dsw-alias-label-primary-foreground`。

**防回归**：`verify-pairs.cts` 的主题令牌守卫把 bundle 里出现的每个 `--dsw-*` 与
「已核对存在于 DSH 主题的允许清单」比对，并额外断言确认框底色走 `bg-layer-*` 而非裸色值。
新增令牌必须先在部署版 checkout 的 `packages/client/ui-theme/src/styles/*.css`（或 client
源码的 `setProperty`）里确认存在，再加进清单——这是防止再次写错令牌名成本最低的关卡。

核对方式（只读）：把主题 CSS 里的 `--dsw-*:` 定义收集成集合，与插件源码里
`var(--dsw-*)` 的引用求差；**必须扫描全部主题样式文件**，只扫
`design-platform.css` 会把 `gradient-shadow-text.css` 里定义的
`--dsw-shadow-lv3`、`--dsw-menu-backdrop-filter`、`--dsw-elevation-prominent`
误判为幻影令牌。对比度可用同法验算：解析主题的浅/深两块静态色，按
WCAG 相对亮度公式算「底色 vs 文字」比值（正文要求 ≥ 4.5）。

回归（`verify-archive.cts`）注意：

- **FakeEl 的 matchSel 不支持 CSS 后代选择器 `A B`**（按「目标→父→祖父」逐级匹配
  parts，`[data-dsh-zh-archive-row] input[...]` 永远查不到）。跨结构的计数断言要逐行
  `r.querySelector('input[...]')` 累加，不要写后代选择器——否则查询恒为 0，会被误判成
  「功能缺失」，实际 DOM 里复选框是存在的。
- **FakeEl 的 `appendChild` 不去重、`textContent` 不从子节点派生**：
  `makeBatchRow` 自身已 append 行，再 append 一次会让 `removeChild` 只摘掉一份、
  残留副本继续被扫描到（表现为后续断言莫名多出一个复选框）；读取菜单项文案要按
  `span[class*="itemLabel"]` 取，不要按 `span:last-child`（带快捷键的项最后一个是
  徽标），也不要读按钮 `textContent`（会拿到克隆时的原文案）。
- **官方菜单夹具必须复刻真实 DOM**（`makeOfficialMenuItem`）：文案放
  `span[class*=itemLabel]`、带快捷键的项再挂 `aria-hidden` 的 `<kbd>` 徽标，并
  如实拼出「文案 + 快捷键」的 `textContent`。早先夹具只手写 `btn.textContent = label`，
  与真实派生结果不符——**锚点因快捷键徽标失配时测试照样绿**，这个 bug 就是这样漏过去的
  （2026-09-24）。改官方 DOM 相关夹具时以真实页面抓到的 DOM 为准，不要手工简化。
- **按行为探测 observer 时必须快照数组**：`for (const obs of fakeObs.slice())`。
  archive-view 的保活回调会在 `cb` 内新建 observer，直接遍历活数组会无限循环；而
  锚点失配时探针必然走完整个数组，于是**挂死而不是报错**（比失败更难定位）。
- **`fakeDoc` 的 `pointerdown` 要转发给全部监听器**：archive-view 与 session-menu
  都在 document 上注册 pointerdown，早先「每类型只留最后一个」的实现会让先注册者
  收不到事件（测试里表现为菜单 observer 拿不到「最近点击的三点行」）。
- **开关重启会让旧 DOM 按钮引用失效**：`archiveViewEnabled` 关→开会先 dispose 旧实例
  再重新 `runArchiveView`，重启前拿到的按钮引用属于已卸载闭包——点它视图能打开
  （闭包里的函数还能跑），但新实例的 settings 订阅不再响应，表现为「panel 在、
  开关翻转却不重建」。真实用户点的是重启后重注入的新按钮，无此问题；测试必须在
  重启后动态重新获取按钮（`liveWsArchiveBtn`）。
- **归档行三点按钮是同行 toggle**：同一行第二次点击是关闭菜单（`menuRowId === row.id`
  分支），测试里「重新打开菜单」要么换一行（跨行点击直接重开）、要么先点一次关掉。
- **「行消失了」必须在展开全部行之后断言**：收起态只渲染 5 行，被取消归档的行在旧
  实现里只是掉出这个窗口、仍留在列表尾部——只查窗口内会得到**假绿**（已实测确认：
  旧 bundle 下窗口内断言通过）。`holdUnarchiveSnapshot` 让 unarchive 通道不改快照，
  用来精确复现「已确认、快照未更新」的窗口。
- **异步通道要 `await flushMicrotasks()`**：官方 `unarchiveSession` 是 Promise，
  乐观隐藏是同步的——先断言同步的「立即消失」，再 flush 后断言成功/失败回调的结果。
- **样式断言用字符串包含**：菜单卡片与归档行灰阶是纯 CSS 常量，写错是静默失败，
  用 `viewCss.indexOf(...)` 钉住关键声明（已反向验证：删掉声明即失败）。

## 服务监控左栏面板：10 行上限 + 隐藏滚动条 + 翻页箭头 + 标题收起

`service-monitor.ts` 的左栏面板一屏最多 10 行，超出靠滚轮或列表下方的箭头翻页，
且不显示滚动条。三个实现要点：

- **高度上限由行高变量算出，不在 JS 里写死像素**：CSS 用
  `max-height:calc(var(--dsh-zh-sm-row-h) * 10 + var(--dsh-zh-sm-row-gap) * 9)`，
  行高 28px（= `line-height:18px` + `padding:5px` × 2）与间距 1px 同时也是
  JS 里 `SERVICE_PANEL_ROW_H` / `SERVICE_PANEL_ROW_GAP` 的值。**两处必须同步**，
  改行高的 padding/line-height 就要改这两个常量，否则翻页步长与「是否溢出」判定
  会偏。注意 10 行需要 289px（`28×10 + 1×9`），按 280px 算会少一行。
- **隐藏滚动条要三套声明**：`scrollbar-width`（Firefox）、`-ms-overflow-style`
  （旧 Edge/IE）、`::-webkit-scrollbar`（WebKit/Blink）。只写 webkit 伪元素在
  Firefox 上仍会露出滚动条（挤压行宽）。
- **箭头走文档流，不要绝对定位浮层**：最初做成 `position:absolute; bottom:2px`
  浮在列表下缘——它会压住第 10 行的文字，而给列表加 `padding-bottom` 逃生位又会让
  可视高度小于 10 行（正是测试里 `panelPageRows(280)` 应为 9 而非 10 暴露的点）。
  现在箭头 `align-self:center` 排在列表下方，不遮挡、不改变行数上限。
- **限高与箭头都只作用于左栏**：选择器带 `:not([data-mount="tab"])`，右栏 tab 维持
  `max-height:none` 撑满容器（原行为）。改这块务必验证 tab 形态没被牵连。
- **标题收起用 `data-collapsed` 驱动纯 CSS，不重建行 DOM**：左栏形态的标题是
  `<button data-dsh-zh-sm-head>`（右栏 tab 保持 `div`，不参与收起），点击切换设置
  store 的 `serviceMonitorPanelCollapsed`（默认 `false` = 展开）后就地写
  `data-collapsed` 与 `aria-expanded`，chevron 由 CSS `rotate(-90deg)` 转向。收起态
  由三条规则表达：列表 `max-height:var(--dsh-zh-sm-row-h)`、
  `[data-dsh-zh-sm-item]:nth-child(n+2){display:none}`（只露排序后第一条 = 最新监控）、
  `[data-dsh-zh-sm-more]{display:none!important}`；三条都带
  `:not([data-mount="tab"])`。行元素只被隐藏、不被移除，所以收起后的首行仍可悬停
  查进程、点击定位目录。`syncCollapsed()` 在每次 `render()` 开头重读 store，语言
  切换与外部状态变化都能同步文案与属性。
- **箭头状态判定放在纯函数里**（`servicePanelMoreState`，按 `scrollTop` /
  `scrollHeight` / `clientHeight` 返回 `none`/`down`/`up`），DOM 侧只做就地写入。
  这样三分支与 1px 容差可以直接单测（缩放 1.25/1.5 倍时行高会有小数舍入，
  严格等值会让「已到底」永不成立、箭头卡在向下）。同一原因，
  `panelPageRows` 对极矮列表返回至少 1 行，避免步长变成 0。

回归技巧：`makeFakeEl` 的 `clientHeight` 由 `style.maxHeight` 派生、`scrollHeight`
由 `textContent` 的行数派生，所以用「设 `maxHeight='289px'` + 写 N 行文本」就能
造出任意滚动几何，不必真的挂载面板。断言要覆盖**点击推进、到底不越界、方向翻转、
回到顶部**四件事，而不只是箭头可见性。

变异验证（`temp/` 下的一次性装置，不入库）：删 `max-height`、分别删三套滚动条声明、
把翻转判定改成永远 `down`、去掉 `:not([data-mount="tab"])` 限定——六项都应被抓到。
收起相关的回归在 `verify-pairs.cts`：设置 store 字段默认值/读写三连，加上
`panelCss` 里的按钮、单行限高、`nth-child(n+2)`、箭头强制隐藏、chevron 旋转五处
字符串断言，以及中英文 `collapseHint:` / `expandHint:` 文案键计数。

> 注意：用 PowerShell 给源文件做字符串替换来验证时，`String.Replace` 在单引号
> 内容下容易被解析成字符重载（报「String must be exactly one character long」），
> 且失败是静默的（源文件没变、测试照样绿）。**变异验证要用 Node 脚本做**，
> 并在变异后确认构建产物里确实不含被删的字符串。

## 主机提示词

`src/lib/index.ts` 注册 settings schema 并用 `scope.watch` 更新内存状态；构建后的 `lib/index.js`
才是 DSH 实际加载的文件：

- `system` 目标包装 `systemPrompt.assemble`，在官方组装完成后同步 section；
- `user` 目标监听 `agent/pre-step`，在 claimed 消息之后插入 notice 上下文；
- 旧 `context` 值归一化为 `user`；
- 只有 `dsh-zh` 和 `dsh-zh-live` 注册，`dsh-zh-hot` 跳过；
- watcher、assemble 包装和事件监听必须随 Fiber 释放。

包装逻辑不得让 schema 漂移或 section 异常中断模型请求；失败时保留原 assembly 并输出一次警告。

### 模型请求中文化（model-locale）

`src/lib/model-locale.ts` 维护两个独立开关（`zhAgentPrompt` 代理角色提示中文化、
`zhToolDesc` 工具说明中文化），与「提示词注入」共用 `dsh-zh` 行 config（DSH 0.1.7 起），
通过 `getModelState()` 读取 `chinese-prompt.ts` 维护的共享状态：

- **共享状态来源唯一**：`modelState` 只由 `chinese-prompt.ts`（`dsh-zh` 命名空间唯一
  注册者）在 `scope.watch` 回调中更新。任何其它模块不得直接改它。
- **会话语言锁定（regime）**：`Map<sessionId, 'zh' | 'en'>`。会话首次请求时按当前
  开关状态判定：会话已产生过 `assistant/message` 视为老会话锁 `'en'`，否则锁
  `'zh'`；锁定后开关翻转不再影响该会话。regime 表是进程内存，随插件实例生命周期存在。
- **两条接缝（0.11.4 起，DSH 0.2.3 契约）**：
  - 段落级（persona / `SYSTEM_SECTION_ZH` / `SECTION_ZH`）注册
    `ctx.on('system-prompt/assemble', ...)`，在瀑布**内部**原地改 `entry.text`。
    必须在这里：`assemble()` 在瀑布之后立刻生成 `systemUpdates()` 快照
    （`packages/core/system-prompt/src/index.ts` 的 renderedSections → systemUpdates
    闭包），装配返回后的改写进不了请求。代价是这些译文会随快照写进会话历史，开关
    打开时老会话出现一次 replacement 更新。
  - 工具说明（`localizeTools`）留在 `assemble-patch.ts` 的返回后改写里：瀑布拿到的
    `PromptPresentation` 只有 sections/contexts/variables，而 agent-loop 直接用
    `assembly.tools` 构造请求（`packages/core/agent-loop/src/agent.ts` 的 buildRequest），
    这条路径仍然有效。
  - `complete: true` persona（minimal）用**瀑布前捕获的副本**恢复唯一段，段落级改写
    必被丢弃：监听器检测到后 warn 一次并跳过段落翻译（工具说明不受影响）。
    守护：`verify-cli.mjs` 的 model-locale stub 会派发 `system-prompt/assemble` 链，
    段落断言因此走真实接缝。
- **0.11.5 补全（DSH 0.2.3）**：长文本放 `prompt-zh-extra.ts`——两句 persona、
  `timeline:planning`、`computer-use:dsh-cua`（Windows 版；当时用首句守卫，其它平台保持原文，
  2026-12-24 起 0.4.0 文本改为整段哈希守卫的两份 Windows 变体，见上）、
  `mcp:codegraph`（逐段替换，保留服务器尾部动态版本提示），以及 `timeline_*` 五件套、
  `cordis_inspect`、`enter_worktree`/`exit_worktree`、`cua_run_code` 与默认 profile
  中出现的 `codex_*` / `mcp__codegraph__codegraph_explore` 工具说明。第三方条目与官方
  条目用同一套精确特征片段守卫：上游文本一变即回退英文。守护：`verify-cli.mjs` 的
  0.2.3 补全块（persona 两句、timeline/CUA/codegraph 段落、五个新工具）。
- **开关1（zhAgentPrompt）**：`deployment:persona` 通过 `PERSONA_ZH` 精确文本匹配，覆盖默认代理；占位符保留。系统级官方段落继续由 `SYSTEM_SECTION_ZH` 处理。persona 匹配键不得带尾部换行；运行时文本先原样查、失败再 trim。
 - **开关2（zhToolDesc）**：工具说明（`TOOL_DESC_ZH` + `TOOL_FLAVOR_DESC_ZH`）+ 官方工具指引
    段落（`SECTION_ZH`，`tool:*` sections、`tools:ptc-only`、`tools:sdk`、`plan:policy` 与
    `team:policy`——Agent Teams 协作策略，官方包
    `@deepseek-ai/dsh-experimental-tool-agent-team` 注册，2026-09-23 补齐；**包名带
    `experimental` 不等于第三方**，判定看注册者）。
    **以 DSH 官方内容为主（0.11.5 起含默认 profile 中少量稳定的第三方条目），两层都带
    特征守卫**：工具描述用 `TOOL_MATCH` 单特征表或
    `TOOL_FLAVOR_DESC_ZH` 多 flavor 表（同一工具名的多种官方描述逐 flavor 匹配：极简模式
    persistent `pwsh`/`bash` 的包默认与 preset 覆盖两套、`str_replace_editor` 默认描述、
    PTC 模式 `run_code` 的 TS/Python 两语言、Agent Teams 与 subagent-control 重名的
    `send_message`/`list_agents`/`interrupt_agent`；全未命中再退回单表，如一次性 pwsh），
    运行时 `description.includes(特征)` 才替换，被第三方插件（如 hashline 替换的 edit）
    的实现保持英文。段落用 `match` 特征片段守卫——hashline/智谱在 Agent 作用域注册的
    同名阴影段落（`tool:read`/`tool:edit`/`tool:web_search`）不含官方片段，保持原样，
    不会被按名盖回内置旧版。`tools:sdk` 先用 `replacements` 分段替换（`split().join()`
    逐段精确匹配）翻固定说明模板，再由 `localizeSdkToolBlocks` 逐工具块处理：
    description 段落复用同一份 `localizeToolDescription`（与工具 schema 同一译文与
    官方特征守卫），声明里的参数 JSDoc 注释由 `SDK_PARAM_DESC_ZH`（`src/lib/prompt-zh-sdk-params.ts`，
    按上游 `collapseProse` 后完整英文原文精确匹配的词典）替换并把译文中的注释结束符
    按上游规则转义；TypeScript 类型签名保留英文。任一层未命中即保持原文。
    `plan:policy` 的文本来自 preset 配置（`{ zh, en }` 条目），仅原文
    逐字一致才替换；section 文本为空（非计划模式）时跳过，绝不凭空注入。
    `team:policy` 用 `match` 守卫（`TEAM_POLICY_MATCH`），另导出上游逐字副本
    `TEAM_POLICY_EN` 供回归脚本用真实原文驱动替换。
- **分段替换必须与上游模板同步（2026-10-18 起的硬约束）**：`subagent` / `subagent_fork`
  的工具描述、`tool:subagent` / `tool:subagent_fork` 段落、`tools:sdk` 与
  `mcp-resource-servers` 都走 `replacements`（`split().join()`）。这类规则**失效时不报错**，
  只留下「前半中文、后半英文」的残句，比整段英文更难发现。上游删句/改词时，`en` 会
  静默不命中。因此：`en` 必须逐字复制上游当前模板（含标点与尾随空格）；一处模板渲染
  多个分支时（`tools:sdk` 的 `function-body` / `repl`）**每个分支都要收录**；若上游
  删掉某句，译文里对应的中文也必须删（见 `team:policy` 的 `create teammates only when`）。
  发现手段见下条「通用英文残片守卫」。
  `replacements` 支持两种段：字面 `{ en, zh }`（`split().join()` 全量替换）与正则
  `{ pattern, zh }`（`String.replace`，译文用 `$1` 保留官方动态值）。正则段是 2026-12
  为 DSH 0.2.3 的 `The concurrency limit of all the subagents is ${n}.` 加的：数字随
  部署的 `maxActiveSubagents` 变化，逐字匹配必然失配。**分段表同时作用于 section 的
  `replacement` / `retirement` 通知字段**（官方在 `mcp:codegraph` 用它们标记旧说明
  失效，服务器名内联在句子里）：这两个字段不进 `text`，只改 `text` 会把这句英文留在
  会话历史里。整串（`{ zh, en }`）与特征（`{ zh, match }`）规则不动这两个字段。
- **通用英文残片守卫（`src/lib/english-residue.ts`）**：逐条断言只守得住「已经想到的
  地方」，所以另设一条**与清单无关**的判据——`findEnglishSentenceRuns(text)` 返回汉化
  结果里残留的「连续英文句子片段」。判据是**三重与**：① 片段 ≥ 20 字符；② 以空格分词
  且至少 3 个含字母的词；③ **至少含一个英文功能词**（`the`/`a`/`is`/`to`/`and`/`you` …）。
  第 ③ 条是防误报的关键：必须保留的标识符序列（`update_goal action resume`、
  `plugin_manager install_bundle`）、产品名（`DeepSeek Harness Web GUI`）、顿号分隔的
  工具名列表都不含功能词，因此不报；真正的英文句子必然含。判前先剥离围栏代码块、
  行内代码、markdown 链接、`[方括号标记]` 与标题行（这些位置本就该是英文）。
  `verify-cli.mts` 用它跑**完整装配后**的全部官方 section（fixture 逐字取自 0.2.1-rc.2
  源码）与全部**已翻译**的工具描述，并配正负样本自证：既断言判据不误报标识符，
  也断言它确实能抓住「前半中文、后半英文」与「整句英文」两种形态——判据被放宽到
  永不命中时测试会失败。工具描述只在「描述确实变了」时断言残片，因为第三方同名工具
  （hashline 的 `edit`、第三方 `lsp`/`bash`）本来就该整段保持英文。
  局限：判据只认句子，不认孤立单词；`inactive` 这类单词语态问题靠逐条断言与人工复核。
- **唯一包装管线（assemble-patch.ts）**：chinese-prompt 与 model-locale 都通过
  `registerAssembleRewriter` 注册改写器，由 `ensureAssemblePatch` 保证
  `systemPrompt.assemble` 只包一层。**禁止再直接对 `systemPrompt.assemble` 赋值**：
  两个模块各自包装时，快速连续热重载的竞态会把旧包装器留在链上（旧 dispose 因
  链头易主而永远无法还原），段落被改写两次——实测 `harness:source` 的 keep 在
  已翻译的中文上二次匹配失败、动态值被清空。ensure 安装时先沿
  `__dshZhAssembleWrapped`/`__dshZhAssembleInner` 标记解链，再把 assemble 重置为
  原型方法（`Object.getPrototypeOf` 的 `assemble` 不受任何包装污染；本插件是部署
  中唯一包装 assemble 的插件，普通对象 stub 无原型方法时退回标记链终点）。
- **不越界**：第三方插件的段落（`tool:hashline`、`team:policy` 等）与工具（`vision_*`、
  `agent_teams_*`、`codex_*`）不在表中，原样保留；工具名与参数名永不翻译。
- **0.10.2 补全的三处**（均落在 `TOOL_MATCH` / `TOOL_DESC_ZH`，不改判定顺序）：
  - `lsp` / `plugin_market` / `load_workspace_dependencies`：此前三张表都没有它们的
    键，`localizeTools` 的第二行 `if (match === undefined && flavors === undefined &&
    replacementRule === undefined) continue` 直接跳过，所以描述原样英文。特征片段取
    各自官方描述的**首句逐字**，足够长、第三方同名工具不会撞上。
  - `bash`：新增的是**非持久** `@deepseek-ai/dsh-tool-bash` 的兜底译文。`flavor` 表
    只覆盖 `tool-bash-persistent`（包默认 + minimal preset 覆盖两套），而 standard /
    ptc / cordis 三个 web preset 在 POSIX 平台挂的是非持久包，描述由
    `bashDescription()` 生成。顺序上 flavor 先匹配、非持久文本不含持久版片段，因此
    落回 `TOOL_MATCH` 兜底。
  - 判定顺序仍是「分段替换 → flavor → `TOOL_MATCH` → `TOOL_DESC_ZH`」，新条目只
    增加了「能命中」的工具数，不改变第三方同名工具的放行行为（回归用第三方
    `lsp` / `bash` 各一条反向断言守住）。
- **2026-12 补全的 21 处（不是 0.2.3 新增，是长期漏收）**：`im_history` /
  `im_members` / `im_read` / `im_read_file` / `im_read_image` / `im_reply` /
  `im_send` / `im_send_file`（`experimental/im`）、`session_send_message`
  （`session/tool-session-control`）、`stagehand_*` 六个（`experimental/browser-use-
  stagehand-native`）、`document_convert` / `document_recalculate` / `document_render`
  （`deliverables/tool-document`，Office 套件）、`list_session` / `list_workspace`
  （`session-query/tool-session-list`）、`subagent_oar`（`experimental/tool-
  subagent-oar`）。原文取自 DSH 0.2.3-alpha.3 的 `docs/tool-catalog.md`（生成物，
  等价运行时 schema）。判定与 0.10.2 三处一致：特征片段取首句逐字，译文放
  `TOOL_DESC_ZH_EXTRA`（`prompt-zh-extra.ts`），`verify-cli.mts` 逐条断言
  「换成中文 + 英文特征清除」，并抽查 `[文件 #12.2 report.pdf]`、投递状态枚举、
  `JSON Schema` 等标识符保持原文。
  **审计口径**：用临时脚本从 `docs/tool-catalog.md` 取全部 86 个工具的真实
  description，复刻 `localizeTools` 的分层判定（含正则段），改动后应
  `exact + flavor + rule = 全部`；唯一允许的「英文残留」是 `bash` / `pwsh` 的
  `[sandbox: file access denied under <mode> mode]` 标记（模型要靠它识别，必须原样）。
- **审计脚本的两个口径坑**（`temp/zh-audit/audit-tool-coverage.mjs`，一次性工具）：
  - 键名正则原为 `^ {2}`（写死 2 空格），而 `TOOL_DESC_ZH.pwsh` 是 4 空格缩进，
    于是误报 `pwsh` 未覆盖——现放宽为 `^[ \t]+`。
  - 覆盖判定原只看 `TOOL_DESC_ZH` 键，于是把「由 flavor 表分派的 `bash` / `pwsh` /
    `str_replace_editor`」全部误报为未覆盖——现按「`TOOL_DESC_ZH` ∪ `TOOL_FLAVOR_DESC_ZH`
    ∪ `TOOL_DESC_REPLACEMENTS` 任一表按名分派即已覆盖」统计。
  - 另：脚本只扫 `.ts`，而 minimal preset 的两条 flavor match 来自
    `packages/bundle/web-app/presets/minimal.patch.yml` 的 `config.description`，
    因此单列标注为「非 .ts 源码、已单独核对存在」，不计入失效——这两条**是有效的**，
    不要因为脚本报失效就删掉分支。
- **验证方式**：`temp/zh-audit/verify-real-text.mjs` 用「模型真正看到的英文原文」
  复刻 `localizeTools` 判定顺序，报告哪些会命中（改后应 `未命中合计: 0 / N`）；
  `src/verify-cli.mts` 侧则以真实 `localeAssembly` 断言译文生效、标识符保持原文、
  第三方同名工具原样保留。
- 实现位置：包装 `systemPrompt.assemble`，在官方组装返回后、agent-loop 使用前原地
  改写 `assembly.sections` 与 `assembly.tools`——complete persona 的 preset 同样生效。
- 开关全关或 settings 服务不可用时零改动；改写失败只 warn 一次并返回原 assembly。

修改此模块后，`lib/model-locale.js` 与 `lib/chinese-prompt.js` 都要在运行进程里生效。
Host 半边热通道（2026-10-17 重写，逐层实测后的结论；实现见 `hot-reload.ts` + `esm-cache.ts`）：

- **行重建本身载不进新构建，且原因不止缓存**：`Entry.update()` 在 fiber 已存在时
  只调 `_patchContext()` 重建 fiber 并复用 `moduleNamespace`，**从不重新 import**；
  只有首次 `init()` 才 import。所以 `set_plugin` 停用→启用、remove/install 往返
  在没有「重新 import」的路径下**永远换不了血**，清缓存也救不了。
- **唯一能换血的路径 = 复刻官方 `partialReload` 三步**（`reloadSelf`）：
  ① 清本包模块缓存（ESM `loader.internal.loadCache` + CJS `require.cache` 双层，
  带备份）；② `loader.import(入口 URL)` 重新求值；③ `registry.delete(旧 plugin)`
  + `registry.plugin(新 plugin)` 重建 fiber 并挂回原 entry。任一步失败都回滚缓存、
  保留旧 fiber 继续服务。
- **删除缓存必须用 `Map.prototype.delete.call`**：Node 24 的 `loadCache` 是
  `LoadCache extends Map` 但它有两套存储，实例方法 `cache.delete()` 只把 type 槽
  置 `undefined` 并不移除条目。官方 hmr 源码注释明确此点。曾误改成 `cache.delete`
  导致逐出恒为 0、热重载静默失效。
- **watcher 用 `hmr.watchConfig`（`packages/boot/hmr`，不是 `vendor/hmr`）**：
  回调已在 HMR 事务队列内，**不得再嵌套 `runExclusive`**。它对本 profile 的
  `configPaths` 有**路径去重**（重复注册直接抛 `config path already registered`），
  所以产物列表必须去重（入口 `lib/index.js` 会被 `lib/*.js` 枚举重复带入）。
- **换血后必须重装 watcher**：`watchConfig` 的 disposer 由 `ctx.effect` 挂在 hmr 的
  `ownerContext` 上，换血替换 fiber 会连带关闭它。因此换血流程先
  `await stopHotReloadWatch()` 干净拆除，新 fiber 的 `apply` 再重新安装；
  所有权标志存 `globalThis` 品牌符号（模块级变量会随重新求值各持一份而失效）。
- **初始扫描过滤不能用 stamp 比较**：`watchExactConfig` 用 `ignoreInitial: false`，
  安装时把每个已存在文件当 `add` 上报一次。用「stamp 是否相同」判它会让**此后每次
  真实构建都被误判为初始扫描**（实测 fires 24→46→68 而 skipped 恒为 24、换血只发生
  一次）。改用「该路径是否已收到过首个事件」。
- **冷启动时 hmr 尚未就绪**：本插件常比 `hmr` 服务先 apply（base bundle 的
  hmr 行 `root: []` 且 `disabled` 依赖 `profileContext`）。此时
  `ctx.get('hmr')` 为 undefined，早期实现直接返回，导致 watcher 永久缺席
  （2026-10-18 重启后实测 `hotReloadWatch: null`，手动往返一次才装上）。
  现改为挂 `internal/service` 事件重试，与 session-delete / web-search 同款模式。
- 判据全部来自运行态：`GET /dsh-zh/api/diagnostics` 返回
  `reload`（最近一次换血的 outcome / cleared / cjsCleared / count）、
  `hotReloadWatch`（installed / failed / generation / fires / skipped / runs）、
  `reloadSequence`、`unloadEviction`、`applyMark`、`preMountEviction`、
  `webSearchLive`（**实时** configured provider + 是否已注册）。
  **`buildId` 只是 `lib/index.js` 的 mtime 实时 statSync，不能当运行态版本证据。**
  只有 `reload.count` 递增 + `generation` 递增才证明新构建真的进了进程。
- **判断选路是否接管要看 `webSearchLive`，不要看 profile patch 文件**：
  写通道可能走 volatile（只改内存、不落盘），patch 里的 `searchProvider` 会
  一直显示旧值。2026-10-17 曾据 patch 文件误判「接管没生效」，实际
  `config.searchProvider.get()` 早就是 `dsh-zh-web`。
- 运行通道细节见 [`../docs/runtime-hmr.md`](../runtime-hmr.md)；
  部署诊断见 [`troubleshooting.md`](troubleshooting.md)「主机文件修改后没有热重载」。

### 其它插件的热装卸与让位仲裁（hot-mount，issue #17）

`hot-mount.ts` 的 `reconcile` 由 profile `package.json` 的 `watchFile` 驱动，
对 `dependencies ∪ dsh.profile.bundles` 的差集做挂载/卸载。2026-12 起补了三条硬约束：

1. **挂载前判据双通道**：`liveEntryNames`（Loader 条目的 `name`）之外，还比对
   bundle patch 插入行的**原始 id**（`liveEntryIds`）。DSH 自己加载 bundle 时用的是
   patch 里写的原始 id，本插件生成的是 `zh-<id>`；两个前缀不重叠，
   所以「原始 id 已在 Loader 里」＝该 bundle 已由宿主加载，直接跳过，不再制造第二份。
   判据放在 `loadHotTree` 之前，跳过的路径不做任何 import 尝试，也不打印与本包无关的
   「热挂载能力不可用」告警。
2. **让位仲裁**：DSH 的 HMR 行默认启用（`base` bundle 的 `hmr` 行），profile manifest
   的 bundles 变化会触发 `reconcileProfile()` 重新组合——比本插件的 1s 轮询 + 500ms
   防抖慢 1–3s（它要先比对全 profile 的模块）。抢跑窗口里两边会各挂一份同名条目，
   client-modules 直接以「同包多源」拒绝整张客户端表，随后 prompt section / 工具 /
   HTTP 路由 / 侧栏 tab 全部 already registered。`findRivalEntries` 把「同 name、
   且 id 不是本插件 `zh-` 前缀」的条目录为竞争者；`scheduleHotMountArbitration`
   在挂载后 1.5s 与 4s 各复查一次，命中就 `hotUnmount` 自己那份并告警
   「热挂载让位」。**保留热挂载而不是一律不挂**：HMR 行被关闭/缺失或组合失败时，
   本插件仍是免重启的唯一通道。定时器随 supervisor 的 `ctx.effect` 清理。
3. **移除只按行 id**：`removed` 分支先取 `hotMountIds(packageName)` 再 `hotUnmount`，
   有账目时用 `disposeEntriesByIds` 精确移除。绝不按包名调 `disposeLiveEntries`
   扫全 Loader——那会把 DSH 自己加载的 bundle 行一起拆掉（`disposeLiveEntries`
   现在只服务于本插件的 `selfCleanup`）。`hotMount` 见到 `handles` 有账但条目已不在
   Loader 时会清账重挂，避免停在「以为活着」的假状态。
4. **禁用 bundle 也是撤销信号**：官方「关闭插件」只把包从 `dsh.profile.bundles` 移除、
   保留 `dependencies`，所以 `snapshotNames`（deps ∪ bundles）的差集是空——`removed`
   看不到它。`bundleRemovals(previous, snapshot)` 单列这类变化，调用方只对
   `hotMountIds` 有账的包动手；没挂过的包一律不碰（那是 DSH 自己的卸载职责）。
   漏掉这一步的后果是僵尸：DSH 已卸载、本插件的临时条目还在跑，用户以为关了实际没关。

回归在 `verify-hotmount.mts`（挂载前冲突跳过、跳过时不生成 `hot-*.yml`、降级不记假账、
按 id 移除不碰宿主行、仲裁空路径）。**不覆盖**：真实 Cordis Include 挂载与延时仲裁
的实际触发需要长跑进程，验收方式是装一个有 `dsh.bundle` + `dsh.client` 的插件后看
日志是否只出现「热挂载让位」而不再出现 `resolves from multiple active Loader sources`。


### 上下文注入中文化（context-locale）

`src/lib/context-locale.ts` 维护开关 `zhContextInject`（与上述两开关共用 `dsh-zh` 命名空间
与 regime 锁定，`regimeOf` 从 model-locale 导出共享同一张锁定表），覆盖三类落点：

- **runtime-context 快照（投影层）**：包装 agent 实例的 `runtimeContext.project`，
  把传入的 sections 与产出的消息一起换成中文。**必须同时翻传入的比较基准**，否则
  `retained.sections` 比较恒失配、每步追加一条快照。包装按实参形状自适应
  0.2.2-rc.2 的单参契约与更早的双参契约；两种都识别不了时该会话快照退回英文
  （不再只翻落盘侧，见 `snapshotLocaleBlocked`）。这是 0.2.1 起的唯一有效路径
  （详见下文「快照为什么不在 pre-step 翻译」）。
- **`Session.append` 接缝**：包装会话的 `append`，兜住链序之外的注入（典型是比本插件
  更外层注册的 `time-context`、`tmux-context`）。只处理 `user/message` + 官方注入
  kind，其余事件与用户消息原样透传；`.d.ts` 与 `id` 不变。
- **~~assemble 改写器~~（0.11.4 已删除）**：0.2.1 起 agent-loop 每步用
  `systemPrompt.refreshContext` 按注册 provider 原文重建 `assembly.contexts`，
  assemble 返回后对 contexts 的任何改写都会被覆盖；0.1.x 已不在 `engines.dsh` 范围，
  因此 `localizeContexts`、按名分派的 `CONTEXT_ZH` 函数表与那条 `registerAssembleRewriter`
  注册一并删除。快照正文只经上面的投影层与 append 接缝翻译。相应回归断言在
  `verify-cli.mjs` 里同步删除，并保留一条「context-locale 不再替换
  `systemPrompt.assemble`」的反向守卫。
- **`agent/pre-step` 行级替换**：监听以 `prepend: true` 注册在链头，对 `next()` 返回的
  decision.messages 做整行锚定模板替换（捕获组重建动态值），覆盖链内官方注入
  （`agent-instructions` / `skill-catalog` / `user-approval` / `compact-checkpoint` /
  `runtime-context` / `plan-mode` / `cordis-host-runner` / `tool-cordis` / `schedule` /
  `subagent-settled` / `time-context`）；source 与 id 原样保留——agent-instructions
  的基线/变更去重、skill 目录 digest、runtime-context 投影归属全部由 source 驱动。

**快照为什么不在 pre-step 翻译（2026-10-27 更正）**：`agent-loop/src/agent.ts` 的
`step()` 遍历 `decision.messages` 时，遇到 `source.kind === 'runtime-context'`
**只用它当「本步需要快照」的信号**，真正 append 的是 `refreshContext` 重建 contexts
后由 `RuntimeContextProjection.project()` 渲染的**新消息**。因此 pre-step 里改旧消息
的正文进不了历史——旧版本「头部译了、正文仍英文」即此因。同理，
`time-context` 以 `prepend: true` 注册且在自己 `next()` 返回**之后**才追加消息，
preset 又在 agent 创建时才挂载，因此它常排在本插件外层、根本不在 `next()` 的返回值里。这两类都由上面两条接缝兜住。
回归见 `verify-cli.mts` 的「投影包装」与「append 接缝」两组（含「同一快照重复渲染
不再追加」的比较语义断言、用户消息原样透传、开关关闭零改动）。

- **time-context 为什么此前整段英文（0.10.2 修）**：`@deepseek-ai/dsh-time-context`
  以自己的 `export const name`（`'time-context'`）作为 `source.kind` 注入一条**独立
  user 消息**，既不叫 `runtime-context`、也不是快照形态，因此 `isDshInjection`
  根本不放行——`LINE_RULES` 里加多少条规则都不会被执行。修复是**两件事**：把
  `'time-context'` 加进 `INJECT_KINDS` 白名单，再补 5 条整行规则（采样行 1 条、
  浏览器时区 resolved / mixed / missing 3 条、间隔行 1 条）。
  该消息正文由 `renderText()` 与 `renderBrowserTimeZoneContext()` 拼出，格式稳定：
  `Time sampled while preparing turn N, step M: <ts>` / `Browser time zone for this
  request: <…>` / `Elapsed since the preceding <baseline>: <elapsed>`。
  **数据与叙述的边界**：时间戳（含括号内 IANA 时区名）、时区名本身、`formatDuration()`
  的时长（`1d 2h 3m 4s`）、`mixed` 后的 JSON 数组全部原样回填，只翻叙述文字与两个
  状态词（`unavailable` → 「不可用」、`mixed` → 「混合」）、两个基线名
  （`model-visible message` → 「模型可见消息」、`step context` → 「步骤上下文」）。
  回归见 `verify-cli.mts` 的四组断言（三种时区形态 + 老会话零改动）。
  规则加在 `LINE_RULES`（快照专用路径只对 `source.kind === 'runtime-context'` 生效），
  实际执行由 pre-step 与 append 接缝两条通道各自覆盖。

**source.kind 的两代形态（DSH 0.1.7 起必读）**：会话格式 v4 要求消息 `source.kind` 是
「生产者自有」的非空字符串，且**显式拒绝 `'plugin'`**——`v3 → v4` 迁移只重写**已落盘**的
历史，实时新消息直接过 v4 准入，用旧写法会让整轮运行抛
`SessionFormatError: format v4 message requires a producer-owned source kind`。
内核把历史 v3 的 `kind:'plugin'` + `plugin:<名>` 迁移为生产者自有 kind
（`@deepseek-ai/dsh-session-format-v3-to-v4` 的 `producerKind()`：已知一方名保留或改名，
未知插件合成 `plugin:<完整原名>`）。本插件因此：

- **写入侧**（`chinese-prompt.ts`）发 `kind: 'plugin:<包名>'`，与迁移对未知插件合成的形态
  一致，历史与新消息的 kind 因此统一；不再写 `plugin` 字段。
- **读取侧**（`isOwnMessage` 与 `context-locale` 的 `isDshInjection`）两种形态都认
  （当前自有 kind 优先，兼容旧 wrapper），否则升级后老会话的注入会漏过、功能静默失效。

**链序是本模块的生死线**：Cordis waterfall **先注册的监听器在外层**。zh_pro 晚于核心
注入器注册，默认落在最内层——其 `next()` 直达 executor，官方注入发生在更外层，
翻译器套不住（实测 persona（assemble 路径）中文而注入消息仍英文即此因）。必须以
`{ prepend: true }` 注册移到链头：先执行，`next()` 返回的 decision 已含核心注入器的
英文消息，翻译后返回。`verify-cli.mts` 的 `makePreStepDispatcher` 忠实模拟该顺序，
并以「内层 fake 注入器追加的消息也被翻译」作为链序回归。

**引导句翻译与「不再有替换代价」**：快照引导句（0.2.2-rc.2 起是
`The following information describes your current session:` 与带
`It replaces earlier versions of this context …` 的替换变体；更早是
`Current runtime context. This snapshot supersedes …`；清空行
`Current runtime context: none. …` 两版一致）由宿主投影层硬编码拼接，官方渲染侧
永远是英文。引导句在 `LINE_RULES` 里按整行锚定翻译，但它**不进 `source.sections`**
——去重只比较 sections，所以翻引导句本身不会引起额外快照。真正的判据是**传入的
sections 有没有跟着翻**：若会话日志里快照事件每步 +1，说明投影包装没生效或没翻
比较基准（0.11.1 在 dsh 0.2.2-rc.2+ 上即此，见 issue #15 与上方双契约说明）。

- **timeline 插件两段 context**：`@deepseek-ai/dsh-timeline` 用 `systemPrompt.context`
  注册 `timeline:state`（`guidance.ts`，单行 JSON 任务树快照，每轮 turn-start 刷新）与
  `timeline:maintenance`（`reminders.ts`，连续多步未保存任务树时出现的固定提醒句，
  原文用弯撇号 `’`，逐字匹配）。两者此前未收录，长期以英文进入注入。处理：
  `timeline:state` 走 `TIMELINE_STATE_RE` 只换标题前缀、JSON 原样回填；
  `timeline:maintenance` 进 `CONTEXT_ZH_VALUES` 逐字表。**不要**翻译 JSON 里的
  `status`/`done`/`unfinished` 等字段值——那是模型与 `timeline_*` 工具共用的结构化数据。
  这两个 section 每轮真实变化时官方就会追加一条覆盖式快照，`content` 与
  `source.sections` 必须同步翻译（去重比较的是后者），回归见 `verify-cli.mts` 的
  「timeline:state 标题前缀换成中文且 JSON 原样保留」等断言。

- **subagent:identity（0.2.3 起的主要漏译点）**：`tool-subagent-control` 的 identity
  段由 `names.parent` 分两形态，且**身份头与后面的指引之间隔一个空行**——`\n\n` 分块
  规则会把一段 identity 拆成两块，用整段正则匹配必然落空（旧 `team:identity` 文案内部
  只有单换行，所以当年能整块命中）。现在的处理是三条正则各管一块：
  `SUBAGENT_ROOT_LINE_RE`（root 单行）/ `SUBAGENT_CHILD_ID_RE`（subagent 三行）/
  `SUBAGENT_GUIDANCE_RE`（`send_message` 行 + 可选的「完成时汇报」行 + `list_agents`
  行，Team 模式无汇报行），外加 `SUBAGENT_ROOT_MISSING_RE` 的单行降级句。
  旧 `TEAM_LEAD_RE` / `TEAM_MEMBER_RE` 保留只用于翻译还没迁移的旧会话落盘文本。
  回归见 `verify-cli.mts` 的「subagent:identity root 形态换成中文」等断言。

tmux-context 等链外层注入由 append 接缝覆盖，不再单独说明。

修改本模块后同样要求 lib/context-locale.js 在运行进程里生效（见上文热重载说明）。

### 智能搜索会话开关（session-search-toggle + search-toggle）

`src/lib/session-search-toggle.ts`（主机）与 `src/lib/client/logic/search-toggle.ts`
（浏览器）实现输入框下方那个按会话生效的联网能力开关。

- **一个 `restrict` 同时关掉工具与提示词（核心机制，勿改成注册空段）**：
  官方 `tool-web` 注册的两条说明段，其 `text` 是
  `({ scope }) => ctx.tools.get('web_search', scope) === undefined ? '' : '<指引>'`
  ——**按该作用域的工具可见性求值**，而 `renderPrompt` 会把求值为空的段丢掉
  （`system-prompt/src/index.ts` 的 `sections.filter(text => text.length > 0)`）。
  因此 `agent.ctx.tools.restrict({ deny: ['web_search','web_fetch'] })` 一处遮蔽，
  工具从模型工具表消失、说明段同时变空。**不要**再注册一份同名空段去覆盖官方段：
  `systemPrompt` 同层重名会抛错，且开关切回开启时无法干净撤销。
- **遮蔽面 = 继承面，不含作用域自身注册**：`ToolRuntime.view(scope)` 只对
  inherited（global 层与祖先作用域层，即 preset 的 tool-web 行）应用 restrictions，
  本作用域 own 注册不受自己 filter 约束。所以本插件自己的 `web_search` 壳必须在
  装壳阶段就按会话状态跳过——`AgentSearchToolDeps.isAgentEnabled?` 就是为此新增的
  判定，`index.ts` 把它接到 `searchToggleHandle.isAgentEnabled`。
- **逐工具 `restrict` 而不是一次 deny 两个名字**：`restrict()` 遇到**未继承**的
  名字会抛 `unknown global tool`（会话所在 preset 没装 tool-web，或只启用其中一个
  工具），逐个注册让缺失项安静跳过、存在项照常遮蔽。
- **状态归属：localStorage 是界面权威，主机是镜像**。客户端组件渲染时直接读缓存
  （`searchToggleRead`），`useState` 只存「本次挂载内的手动覆盖」，避免依赖惰性
  初始化函数（回归桩的 `useState` 不回写，惰性初始化不会被执行）。挂载时 POST
  一次把缓存态灌进主机镜像——**主机进程重启后镜像为空，按默认开启处理**，这是
  已知且接受的行为。
- **逆序释放**：每个会话一组 disposer，`agent/disposed`、开关切换、Fiber 卸载三处
  都要撤销（否则同名会话重建会漏遮蔽）。
- **路由挂在既有 `/dsh-zh/api` 分发器上**（`session-delete.ts` 的 GET/POST 两处
  各一行调用 `handleSearchToggleRoute`），**不要**另注册 `kind:'prefix'` 路由：
  两个同路径 prefix 路由会互相抢占，行为不确定。句柄未装配时该函数返回 `false`
  把路径让回分发器，绝不伪造成功响应。
- **配色令牌（踩过的坑）**：开启态必须用 `--dsw-alias-state-business-primary`，
  关闭态用 `--dsw-alias-label-secondary`（与 `PermissionSelect.module.css` 的
  触发器文字色一致）。**禁用 `--dsw-alias-brand-primary` 作开启态**：浅色主题下它
  解析为 `--dsw-static-neutral-bluish-1000` = `rgb(15,17,21)`，与
  `--dsw-alias-label-primary` 同值，开关前后饱和一致、肉眼无变化。改动配色时用
  `design-platform.css` 逐级展开静态色确认两态**取值不同**，不要凭令牌名猜测。
  `verify-pairs` 已按「开启态 ≠ 关闭态」与「开启态不用 brand-primary」两个方向钉住。
- **悬浮/聚焦反馈必须用注入的 CSS，不能用内联 style**：内联写不出 `:hover`，只写
  内联会出现「鼠标移上去完全没有反应」（2026-10-23 实测）。当前实现把静态外观、
  `:hover:not(:disabled)`（`--dsw-alias-interactive-bg-hover`）、`:focus-visible`
  （`0 0 0 2px var(--dsw-focus-ring-color, …state-business-primary)`）与
  `:disabled` 全部放进 `SEARCH_TOGGLE_CSS`，经 `document.head` 注入
  `<style data-plugin-css="dsh-zh/search-toggle.css">`（装配时注入、Fiber 卸载时移除，
  与 `service-monitor.ts` 同款）。内联只保留随状态变化的 `color` 与 `opacity`。
- **尺寸对齐邻居**：height 28 / fontSize 13 / lineHeight 20 / fontWeight 500 /
  padding `0 4px 0 8px` / `border: none` / `background: transparent` /
  `border-radius: var(--dsw-radius-sm)`，与同行的权限与模型触发器一致；随手写 24px
  会在一行 control 里显得矮一截。
- **两级开关，注意总开关要反向撤销主机状态**：会话级开关（按钮）只影响单个会话；
  设置页 `searchToggleEnabled` 是功能总开关。关闭总开关时客户端 `unmount()` 槽位条目
  并移除样式（组件永不渲染），同时 POST `{ feature: false }` 让主机
  `setFeatureEnabled(false)` **撤销全部 restrict 并清空会话表**。不能只在客户端隐藏
  按钮：用户此前关过的会话，其 `tools.restrict` 仍挂在活着的 Agent 上，会留下
  「按钮没了但搜索用不了、且无入口恢复」的死角。关闭期间 `setEnabled` 直接返回（不写表），
  避免下次开启时冒出用户没设过的状态。
- **回归桩不要补 `document.head`**：`verify-pairs.cts` 刻意让 `document.head` 保持
  `undefined`。补上它会把六个模块的样式注入路径（六处 `head.appendChild` + `assets`
  的 `querySelector`/`querySelectorAll`/`MutationObserver.observe(head)`）同时激活，
  而这些路径从未在该桩下跑过，实测直接 OOM 或挂起，且崩溃点远在新断言之前、极易
  误判。按钮的 CSS 内容改由 `exports.searchToggle.css` 直接断言即可。

### 网络搜索（web-search + agent-search-tool）

`src/lib/web-search.ts` 注册组合 provider `dsh-zh-web` 并接管 web 实例的后端选择
（WeakMap 记忆原值，关闭/卸载恢复）；`src/lib/agent-search-tool.ts`
在 Agent own scope 注册 `web_search` 工具壳与 `tool:web_search` section。实现要点：

- **接管写入通道必须按宿主代际选择（勿退回旧写法）**：DSH ≤ 0.2.0 的
  `WebRuntime` 有 `searchProviderId` 实例字段；**0.2.1 起（commit `fda98dadd2`）
  该字段被移除**，改读 `config.searchProvider` 这个 volatile 引用。此时
  `web.searchProviderId = 'dsh-zh-web'` 只是往实例挂一个没人读的普通属性，
  接管会**静默失效**（2026-10-17 实测：0.2.1-rc.2 上 grep `lib/index.js` 已无该
  字段）。`writeSearchProviderSelection` 因此**先写运行态、再持久化**：
  ① 旧宿主实例字段或 `Symbol.for('cosmokit.volatile.write')`（不经过 Loader，
  在 HMR 事务内也安全，运行中安装/热重载后立即生效）；②
  `ctx.settings.update('web', { searchProvider })` 只负责把选择写进 profile
  patch——它内部走 `configEditor.edit → hmr.runExclusive`，而热重载的 apply
  本身就在 HMR 事务里，嵌套调用必被拒（`HMR transactions cannot be nested`）。
  持久化失败不能把接管标记为失败，否则运行中安装/热重载永远选不中 `dsh-zh-web`；
  下次 apply（冷启动）会再尝试落盘。清空覆盖**不能**用
  `update(..., { searchProvider: undefined })`：官方 `cloneJsonShaped` 跳过
  `undefined` 键（稀疏补丁语义），写入等于没写；必须
  `settings.mutate('web', [{ op: 'unset', path: ['searchProvider'] }])`。
  卸载恢复同样先恢复运行态，再尝试持久化，避免在 HMR 事务内留下指向已注销
  provider 的选路。
- **原值与恢复 disposer 的生命周期（2026-10-23 卸载实测）**：
  - 接管前的原值必须存在 `globalThis` 品牌符号里的 WeakMap（`sharedWeakMap`，
    key 如 `deepseek-harness-zh_pro.web-search-originals`）。模块级 WeakMap 会随
    热重载换实例丢失，新实例会把当前值 `dsh-zh-web` 记成原值，卸载时“恢复”到自己。
  - 记录原值时优先读 web 行的**持久化 config**（`ctx.loader.entries()` 里
    `name === '@deepseek-ai/dsh-web'` 的 `options.config.searchProvider`），
    运行时值只作回退——volatile 选路可能被别的路径临时重置。
  - `installWebSearchProvider` / `installWebFetchProvider` 返回的 disposer
    必须由 `installWebSearchRetry` / `installWebFetchRetry` 用
    `ctx.effect(() => () => cleanup?.())` 挂到插件 fiber 上。只返回不注册时，
    热卸载会注销 provider，但选路永远停在 `dsh-zh-web`，卸载后所有搜索报
    `configured provider ... not registered`。
  - 原值未知（跨进程接管过、持久化值也已是本插件）时，恢复为第一个可用的
    非本插件 provider（search 优先 `deepseek-official`，fetch 优先 `http`）；
    没有可用项才清空覆盖。绝不能留已注销的 id。
  `publishLiveSelection` 必须在写入**之后**调用，诊断里的 `configured` 才是
  实际选路；写入前调用会一直显示旧值。
- **优先级列表 `zhSearchOrder`** 驱动复合 provider 的尝试顺序
  （`ZH_SEARCH_ORDER_DEFAULT`：`deepseek-search-api` → `zhipu-web-search-prime`
  → `ZH_FREE_MULTI_BACKEND_ID`）。占位 id `dsh-zh-free` **不是真实注册的
  provider**，只表示「走内置 freeSearch 级联」。跳过规则：未注册 → 跳过；
  `available()===false` → 跳过；失败 → 记降级诊断后继续；成功但整批缺简介 →
  记为回落候选后继续；`AbortError` → 立即上抛**绝不换后端**；全部失败/无摘要 →
  有候选给候选，否则抛最后一个错误；列表为空 → 不接管。
  **不要**用 `signal?.aborted === true` 在循环里复查——TS 会把跨 `await` 的
  `aborted` 收窄成 `false` 并报 TS2367，必须走 `wasAborted(signal)` 函数读取。
- **让位信号是智谱包行**（`ZHIPU_PACKAGE_NAME` 在 `ctx.loader.entries()` 中），
  而非探测智谱壳：行注册先于插件 apply，挂载顺序无关，避免双向注册竞态。
  视图占用按 description 特征分类（官方片段与 `model-locale.ts` 的
  `TOOL_MATCH.web_search` 同源，改动需双侧同步；`/Zhipu|智谱/` 智谱壳；
  `/zh_pro/` 自身幂等；其余保守让位）。
  **官方占用是唯一例外**：`zhSearchPerQuery > 0` 时接管官方定义（官方
  `tool-web` 把合并上限硬编码成 `WEB_SEARCH_MAX_RESULTS = 8` 且多查询轮询交错，
  不阴影就拿不回控制权）；为 0 时维持原让位，保证零回归。
- **`tool:web_search` 是替换段，不是新增段（2026-10-23 修正）**：官方
  `dsh-tool-web` 以 `order = getSectionOrder('TOOL_WEB_SEARCH')`（2000）注册同名
  section；本壳若自定 order（曾用 110），同名覆盖后会把整段从工具说明区挪到
  persona 之后，违反「只替换文本、不改排序」的契约。注册时用
  `systemPrompt.getSectionOrder('TOOL_WEB_SEARCH')`，旧宿主无该方法时回退 2000。
  智谱插件的 `tool:web_search` 同样是替换段，两侧必须同改。
- **`zhSearchPerQuery` 与 `zhWebSearch` 解耦**：壳的装壳条件是
  `isEnabled() || perQuery() > 0`。前者管「后端由谁提供」，后者管「结果怎么
  裁剪/合并」，用户可能只要后者（后端仍走部署配置）。execute 每次实时读
  `deps.perQuery()`，改条数无需重建壳。
- **分组合并 `mergeSourcesGrouped`**：查询一保留前 N 条 → 查询二保留前 N 条，
  跨查询 URL 去重（保留首次出现）。与官方 rank 轮询的区别是各查询成块出现。
  `sections` 随 `presentationMeta` 一起持久化，回放时分节标题仍正确；
  官方 `web` 结果卡片按扁平 `sources` 渲染，**不支持分节**，卡片按分组顺序平铺。
- **返回值新增字段必须同时改进 output schema（2026-10-18 事故）**：工具定义里
  `output.schema` 是 `additionalProperties: false`，宿主按它严格校验 execute 的
  返回值，**出现任何未声明字段都会让整次调用变成 `INVALID_TOOL_OUTPUT`**：
  ```
  Error: tool "web_search" returned invalid output:
  "value.sections" is not a declared property (additionalProperties: false)
  ```
  加分组模式时返回值带了 `sections` 却没声明，连续 3 次 web_search 全失败。
  给 `output.schema.properties` 补 `sections`（含内层 `query`/`sources` 与来源
  项字段，内层同样 `additionalProperties: false`）。`verify-cli.mts` 有守卫：
  直接比对 `output.schema.properties` 的键集合与分组返回键集合。
- 注册冲突用 `registerWithTakeover`（8 次 × 25ms 等待旧 Fiber 释放），
  每次重试前重新探测智谱包行，出现即主动放弃——绝不与智谱竞速。
- 收敛触发点：`agent/created` / `agent/disposed` / `agent-preset/selected`、
  `zhWebSearch`/`zhSearchOrder`/`zhSearchPerQuery`/`zhPrompt` settings watch
  （chinese-prompt 的 `onModelStateChanged` 钩子）、web 服务就绪（index 的
  retry install 成功后 refresh）、智谱热装卸（index 的 reconcile 监听 profile
  manifest）。事件监听器绝不向事件总线抛错（Cordis emit 同步串联）。
- 工具 execute 走 agent 作用域 `web.search` seam——后端选择已被 provider 接管，
  因此智谱联动对 zh_pro 壳与智谱壳一致生效。结果净化（URL 白名单/链接文本
  转义/控制字符折叠）参照智谱壳同级语义实现，零跨包 import。
- **客户端不能 import 主机常量**（构建器把 `src/lib/client/**` 片段按顺序拼进
  同一个工厂函数）：`settings-section.ts` 里保留一份 `SEARCH_ORDER_DEFAULT`
  同值副本，改动 `constants.ts` 的默认顺序时必须同步 `verify-pairs.cts` 的
  双侧一致性断言。
- 传输层（学习 Hermes ddgs 的 primp 浏览器指纹伪装）：`web-search.ts` 导出
  `webSearchTransport`（Chrome 风格 cipher/sigalgs/ecdhCurve 的 `https.Agent`，
  手动 gzip/deflate/br 解压与重定向跟随）；测试经替换其 `request` 属性注入 mock
  （ESM 绑定只读、对象属性可变）。注意：TLS 指纹**不是** DDG 202 的决定因素
  （2026-09-23 受控复测四种指纹同拿 202），DDG 按 IP + 请求量限流，故它只当
  尽力而为的主引擎，可用性靠 Yandex/Bing。
- 免 Key 引擎集：DDG html→lite（主引擎，`withDdgQueue` 全进程排队串行 + 60s 限流
  记忆 `ddgRateLimitedUntil`，测试用 `resetWebSearchEngineState` 重置）→
  Yandex（`yandexSearch`：**旧端点** `/search/site/?text=&web=1&searchid=<随机数>`，
  `parseYandexResults` 解析 `b-serp-item` 块；正文 captcha 标记按**失败**归因；
  中文命中词是**逐字** `<b>` 包裹，剥标签必须用空串，用空格会拆散 CJK 词）→
  Bing（主机 `cn.bing.com` → `www.bing.com`，每台主机 RSS 通道 `parseBingRss`
  优先、HTML 通道 `parseBingResults` 兜底；HTML 侧用 `unwrapBingUrl` 解包
  `ck/a?u=a1<base64url>` 跳转）+ Wikipedia opensearch（`parseOpensearchJson`）
  并发兜底、URL 聚合去重（**合并顺序即优先级**）。Bing/Yandex 都过相关性闸门
  `looksRelevant`（`queryTokens` 取拉丁词 + CJK 二元组）：整批结果零重叠时丢弃
  该通道——2026-09-23 实测本机 IP 上 `www.bing.com` 对中文查询返回完全无关的
  投毒结果。brave/google-wml/mojeek/startpage/yahoo 实测被反爬拦截或结果不可
  解析，不纳入（证据脚本 `temp/` 下）。
- Key 型引擎层（`freeSearch` 第 0 层，排在免 Key 引擎之前）：`tavilyReady(ctx)`
  为真才试；`tavilySearch` 走 `https://api.tavily.com/search`（POST JSON，
  `Authorization: Bearer`，`search_depth: basic` = 1 点额度），`parseTavilyJson`
  解析 `results[]` 并把 `content` 截到 `TAVILY_SNIPPET_MAX`（500 字符）。HTTP
  429/432 记 `tavilyBackoffUntil`（1h）后退避降级。凭据经 `credentials.ts` 三层
  解析（credentials 服务 → 环境变量 → `$DSH_HOME/.credentials.yaml` 的 `refs:`
  段），键名 `TAVILY_API_KEY`。**密钥只进请求头**，绝不进请求体、错误消息、日志
  或诊断快照。
- 凭据隔离（测试）：`verify-websearch.cjs` 启动时把 `DSH_HOME` 指向临时目录、在
  其中写 `.credentials.yaml` 夹具，收尾删除并恢复原值。**不隔离就会读到开发机真实
  凭据**——本机一旦配了 `TAVILY_API_KEY`，所有场景都会额外尝试 Tavily，断言随机器
  漂移（2026-09-23 踩过：靠 `transportLog.length` 计数的断言直接失败）。
- 失败归因：`freeSearch` 用 `FreeEngineOutcome` 逐引擎记账，全空且有引擎真实失败
  时抛 `WEB_PROVIDER_ERROR` 并把每个引擎的归因串进消息（`engineOutcomeLabel`）；
  只有「全部引擎都通但都没结果」才返回空数组。
- 降级运行态记录：每次「智谱失败 → 多引擎后端」都在 `web-search.ts` 落一条记录
  （时间/错误码/消息/查询，存 globalThis 品牌化符号、跨实例可见），经
  `/dsh-zh/api/diagnostics` 的 `webSearchFallback` 字段暴露。工具返回值本身
  看不出后端归属（降级后照常返回结果），该记录是「联动真的发生过」的唯一
  硬证据：敏感查询后 `count` 递增且 `last.code` 为 `ZHIPU_CONTENT_FILTERED`，
  正常查询不改变 `count`。
- **缺简介闸门**（`hasUsableSnippets` + `SNIPPET_COVERAGE_MIN = 0.5`）：智谱搜索
  **成功**但结果简介覆盖率低于阈值时，视为该后端降级并改走 `freeSearch` 重取同一
  查询。成因（2026-10-16 实测定位）：智谱插件被禁用后其 provider 仍 `available()`
  （`zhipu-search.ts` 的 `available()` 在关闭态看内置 DeepSeek 凭据、`search()`
  走 `deepseekSearch` 直连），而 DeepSeek 的 `web_search_result` 项只有
  `title`/`url`/`encrypted_content`/`page_age`（正文加密、本地不可解），`text`
  块也不带 `citations` —— 整批结果零简介（10/10 条缺失），用户只看到标题与链接。
  对照实测：Yandex 14/14、Bing RSS 与 HTML 各 10/10 条自带简介，故换到免费后端
  即可恢复简介（端到端实测 0/10 → 10/10）。
  两条不变式：① **绝不比不加闸门更差**——智谱结果存为 `snippetPoorFallback`，
  `freeSearch` 抛错或返回空结果时回落它（含 `maxResults` 幂等裁剪），只有免费
  后端真的给出结果才替换；② 智谱返回**空结果**是合法「无结果」，不触发闸门
  （`hasUsableSnippets([]) === true`）。触发次数与最近查询记在
  `webSearchSnippetFallback`（与「智谱失败降级」分开计数——缺简介时智谱并未
  失败，混计会让诊断看不出真实成因），同经 `/dsh-zh/api/diagnostics` 暴露。
  `resetWebSearchEngineState` 一并清零该计数，供测试逐场景隔离。
- 行为回归在 `verify-websearch.cjs`（解析器 7 组 + provider/级联/传输 mock
  25 组 + 缺简介闸门 6 组 + 工具壳 10 组 + esm-cache 1 组，共 49 组）；该脚本是
  无 `.cts` 源的独立 `.cjs`，与三个构建产物回归并存，`npm test` 不包含它，按仓库
  验证命令单独运行。
  传输 mock 里 Bing 夹具要按 `format=rss` 分流（RSS 体 vs HTML 体），查询词还需
  与夹具结果有词元重叠——相关性闸门会把「与查询零重叠」的整批结果当投毒丢弃；
  兜底路径的 handler 还必须处理 `yandex.com`（Yandex 已在并发兜底组里），否则
  会以「unexpected URL」的形式变成一条假的引擎失败。
  **智谱优先场景的 mock 必须给结果带 `snippet`**（如「联动: 智谱已注册且可用」
  与「智谱敏感过滤失败」两组），否则会被缺简介闸门判定为降级、转去免费引擎，
  断言随之失效。

### 网页读取（web-fetch）

`src/lib/web-fetch.ts` 注册组合 provider `dsh-zh-web-fetch` 并接管 `web.fetchProvider`，
结构与 web-search 完全同构（WeakMap 记忆原值、三通道写入、注册 effect 异步驱动的
接管重试、duplicate 复用分支），开关 `zhWebFetch`（默认开）与优先级
`zhFetchOrder`（默认 `deepseek-fetch-api` → `zhipu-web-reader` →
`ZH_FREE_FETCH_BACKEND_ID`(`dsh-zh-free-fetch`) → `http`）经
`getModelState()` 读取、`syncFromSnapshot` 联动（`chinese-prompt.ts` 同步维护）。
实现要点与差异：

- **复用搜索的传输层但独立导出**：`webFetchTransport.request` 委托
  `webSearchTransport.request`（同一 Chrome 指纹实现）。单独包一层对象的原因：
  verify 注入 mock 时替换 `webFetchTransport.request` 属性，与搜索回归的
  mock 恢复顺序互不踩踏。
- **免 Key 环（占位 id `dsh-zh-free-fetch`）**：参考 Hermes agent 的
  `plugins/web/keyless_mcp.py`。三家端点：Exa MCP（SSE 壳，`parseMcpText`
  按 JSON body 与 `data: ` 行双路剥壳——SSE 分割只认 CRLF/CR/LF，
  `splitlines()` 会把 CJK 正文里的 U+2028/U+0085 当换行切断 `data:` 行）、
  Parallel MCP（JSON 壳，`full_content` 缺失拼接 `excerpts`）、Keenable
  （GET + `X-Keenable-Title` 头）。**Firecrawl 未纳入**：2026-10-19 实测匿名
  `/v2/scrape` 对本机 IP 返回 HTTP 403。限流记忆 `rateLimitedUntil`（60s，
  `resetWebFetchEngineState` 重置）。与 Hermes 的 round-robin 差异（固定顺序）
  与原因见 behavior.md「网页读取」章。
- **URL 闸门 `isFetchableUrl`**：仅公开 http(s)、拒绝内嵌凭据与本机/私网字面量；
  不做 DNS rebinding 防护（与智谱 http-fallback 同边界）。正文包不可信边界标记
  （`wrapUntrusted`），200k 字符截断（`clampContent`）。
- **诊断**：`getWebFetchSelectionState` / `getWebFetchFallbackState` 经
  `/dsh-zh/api/diagnostics` 的 `webFetchSelection` / `webFetchFallback` 暴露。
- 行为回归在 `verify-websearch.cjs` 尾部（fetch 5 组：parseMcpText 壳/U+2028、
  URL 闸门、免 Key 环限流记忆、优先级链与开关联动、接管/幂等/恢复原值）。
  接管测试夹具注意：mock 的 `settings.update` 必须把 `fetchProvider` 回写到
  实例字段（模拟宿主 volatile 同步），否则幂等断言会误判产生新写入。

## CLI 规则

`src/bin/dsh-zh.mts` 编译生成的 `bin/dsh-zh.mjs` 优先直接运行 profile store 内 bundled `dsh`。
Windows PATH 回退遵循
PowerShell 的 `.ps1` 优先级；常见 npm/pnpm Node `.cmd` shim 会解析固定入口后直接执行，
避免 `%VAR%`、引号和尾反斜杠被 cmd.exe 二次解释。无法解析的 shim 遇高风险参数时必须失败，
不能静默篡改。

profile patch 只编辑带 `# dsh-zh:begin/end` 的受管块，同时兼容旧版无标记首行。删除最后一行
后必须写回合法顶层数组 `[]`。

不要用 `postinstall` 或 `preuninstall` 实现热装卸：安装生命周期只负责生成 TypeScript 构建产物，
实际安装/卸载副作用仍必须由显式 CLI 和主机监督器完成。`pnpm link:` 若不触发 `prepare`，先手动运行
`npm run build`。

## 修改流程

1. 先确认需求属于用户行为、实现、架构还是排障文档。
2. 修改上游术语或 DOM 标签前读取部署版原文。
3. 修改标识符后全局搜索旧名和新名；`node --check` 不会发现未定义变量。
4. 执行 `npm run typecheck`、`npm run build`，再执行 [`../AGENTS.md`](../AGENTS.md) 规定的语法检查和三组回归。
   回归脚本定位被测模块不要按 MutationObserver 实例索引（archive-view 等模块内部有多个
   observer、保活回调运行期还会再创建，索引随实现漂移，且遍历活数组会被新建项撑成死循环
   ——快照后再遍历）；从 bundle 导出确定性入口调用（如 `exports.sessionBatch.pass`、
   `exports.settingsStore`）。Fake DOM 夹具要与被测代码能力同步补齐（`matches`、深克隆
   `cloneNode`、`:first/:last-child` 伪类、`*=` 属性选择器、document 级查询），否则断言
   假绿或装置缺方法崩溃；查询断言还要避开后代选择器 `A B`——mock 的 matchSel 按
   「目标→父→祖父」逐级匹配 parts，后代选择器恒查不到，跨结构计数改逐行查询。
5. 客户端/主机改动验证实际运行副本、Fiber 与 GUI；不能以重启代替热路径。
6. 用户可见行为同步双语 README 与 `behavior.md`；新的故障模式更新
   `troubleshooting.md`；发布要求只写入 `release.md`。

## 桌面版 DSH 适配（2026-09-27）

- `src/lib/util.ts`：`argvProfile()` 拆出纯函数 `profileNameFrom(argv, electronVersion)`——桌面 Host（Electron RunAsNode）argv 不带 `--profile`，`process.versions.electron` 有值时判 `desktop`；显式 `--profile` 仍最优先。修的是热挂监督器/manifest 监听锚到 web profile 造成跨 profile 干扰的问题。
- `src/bin/cli/invocations.mts`：`runDshPlugin` 按名拒绝 `desktop` profile（含阻止 pnpm 兜底绕过 dsh CLI 保护）；`src/bin/cli/main.mts`：desktop profile 未显式 `--port` 时默认 19387。
- 官方 `app:web-surface` 段落按实际端口动态生成（桌面 19387）；`model-locale.ts` 的 URL 提取是正则（`at (https?://…)`），端口无关，无需改动。
- 回归：`src/verify-cli.mts` 桌面探测块（profile 探测矩阵 + CLI 拦截 spawn 断言）。
- 共性事实与验收记录见工作区根 `docs/dsh-desktop-support.md`。

## 插件同步（跨 profile 一键同步）

`src/lib/plugin-sync.ts` 实现「把**当前 profile 的另一侧**已装的插件同步进当前 profile」：
在 `web` 里跑方向为「桌面版 → 网页端」，在 `desktop` 里跑为「网页端 → 桌面版」
（`sourceCandidates(target)` / `defaultSourceProfile(target)`，请求参数 `source` 可覆盖）。
主机半边提供差异计算 `planPluginSync()`、执行编排 `runPluginSync()` 与路由 `handlePluginSyncRoute()`；
路由挂在 `session-delete.ts` 的 `/dsh-zh/api` 分发器上（GET 与 POST 两处各一行），
沿用同一套 `owner` 准入 + 同源/CSRF + `application/json` 信任围栏（Host 白名单与认证由宿主承担）。

**关键决策：不自己 spawn pnpm，而是复用官方 `pluginManager` Service。**
三个硬理由（改实现前必读）：

1. 桌面 Host 的 PATH **不含 node/pnpm**（`apps/desktop-host/src/index.ts` 只把 `process.argv[6]`
   拼进 PATH），官方实现经 `profileContext.packageManager` 用 Electron 可执行文件代跑内置 pnpm；
   自己 spawn 在桌面版直接找不到命令。
2. 官方实现自带 peer 兼容检查（`incompatible-version`）、失败时把 `package.json` 与
   `pnpm-lock.yaml` 回滚、profile 文件锁（`withFileLock`）与构建脚本审批（`pendingBuilds` /
   `approvedBuilds`），自研要重造这些且极易遗漏。
3. 与桌面应用侧栏「插件」页、`dsh plugin` 是**同一个** Service，不绕过 CLI 的 desktop 保护——
   本路由只操作插件自己所在的 profile，从不触碰其它 profile。

差异规则（`planPluginSync`）：参考有、当前无 → `install`；两边都有且**参考版本更高** → `upgrade`；
版本等价但参考选了 bundle、当前未选 → `enable`；两边都有且**当前版本不低于参考** → `skipped`
（界面单独列出，不进 `entries`）；其余归入 `current`（不产生动作）。
**只增不减**——从不降级，也**绝不把包留在已删除状态**：同名包只取版本号更高的一侧。
参考 profile 全程只读。

**`upgrade` 必须两步：`removeBundle` → `installBundle`（2026-10-27 实测修正）。**
官方 `installBundle` 在 `ownerContext.get('hmr') !== undefined` 时，若 spec 的包名已存在于
profile 的 `dependencies`，会在 **pnpm 启动前**抛 `ManagementFailure('already-installed')`
（`packages/boot/plugin-manager/src/index.ts` 的 `specPackageName` + `Object.hasOwn(before, known)`）——
它假定调用方已卸载旧版本，官方插件页的 update 也正是 remove → install 两步。
早先的实现对 `upgrade` 只调 `installBundle`，导致**所有升级条目必然失败**：现场 5 个条目全部
`code=already-installed`，且**没有产生任何 `operation-*` 日志目录**（这是「失败发生在 pnpm 之前」
的决定性判据，可用于区分网络/注册表/构建脚本类失败）。`install`（全新包名）与 `enable`
（只改 bundle 选择）不受影响，仍是一次调用。

`upgradeInstalled()` 的失败语义（重要，勿简化成「删了再装」）：

- **卸载失败**（返回 `error`，如 `not-removable` / `stop-profile` / `bundle-in-use`）→ 旧版本仍在，
  原样上报并附「当前版本未被改动」，**绝不继续安装**。
- **装新版本失败** → 按 `entry.current` 经 `specFor()` 还原旧 spec 回滚（回滚不带 `approvedBuilds`），
  条目文案改为「新版本未生效，已回滚到 …」；回滚也失败则写「请手动重装 <spec>」。
- **运行时没有 `removeBundle`**（更老的 DSH）→ 返回 `application: failed` +
  可读 `diagnostic`，不退化成单步 `installBundle`（那必然再撞 `already-installed`）。
- 常见的新版本装不上原因是 pnpm 11 默认 `minimumReleaseAge`（24 小时观察期）挡下新发布，
  此时 profile 的 `pnpm-workspace.yaml` `minimumReleaseAgeExclude` 需补该版本，否则回滚会生效。

`describeError()` 必须为「只有错误码、没有 `diagnostic`」的预期拒绝补中文原因：
`ManagementFailure` 只带 `code`（细节留给调用方按语言渲染），早先直接透传 `diagnostic`
会让 `already-installed` 这类失败在界面上只显示「失败」而无原因（`message` 为 `null`）。
映射表是 `MANAGEMENT_CODE_TEXT`，未知码仍回 `null` 并走通用失败文案 + 错误码。

版本比较（`versionCore` / `compareVersions` / `compareRecorded`，纯字符串实现，不引 semver 依赖）：
先从记录值抽出可比较的版本核心（剥掉 `^`/`~`/`>=` 等范围前缀，`npm:别名@~2.0.0` 取 `@` 之后），
按 semver 逐段比数字、再比预发布（带预发布的小于同号正式版，`1.0.0-beta.2` > `1.0.0-beta.1`，
build metadata 忽略）。`link:`/`file:`/`portal:`/`workspace:`/git/https 等返回 `null` 表示无法
按版本号比较，此时退回「记录值不同即按参考同步」。比较结果为等价（0）时不判 `upgrade`，
因此 `^4.0.0` 与 `4.0.0` 这类纯写法差异不会触发无意义的安装。

`specFor()` 把参考 profile 记录的依赖值还原成 install spec：`link:`/`file:` 原样保留
（profile 里已是绝对路径），git/tarball/`npm:` 别名原样保留，`workspace:` 退化为包名，
其余（版本范围）拼成 `name@range`。`link:` 由 pnpm 自己规范化，不必预转换。

安全围栏（`resolveSource`）：参考 profile 名必须是 `profiles/` 下已存在的单层安全目录名
（复用 CLI 的 `validateProfileName`，拒绝 `/`、`\`、`.`、`..`、`node_modules`），
且不得等于当前 profile；未显式指定 `source` 时按 `sourceCandidates(target)` 顺序（当前 profile
的另一侧优先）逐个试，第一个通过校验的即参考；`pluginManager` 缺席时 `runPluginSync` 直接失败而非静默成功。

客户端半边：`src/lib/client/logic/plugin-sync.ts`（store + fetch，已登记进
`scripts/build-client.mts` 的 `BODY_ORDER` 与 `exports.pluginSync`），UI 在
`src/lib/client/logic/settings-section.ts` 的「插件同步」收缩卡片
（复用 `collapseCard`；文案在 `data/settings-dicts.ts` 的 `SETTINGS_ZH`/`SETTINGS_EN`）。

回归：`src/verify-cli.mts` 末尾的「插件同步」块——用临时 `DSH_HOME` 搭两个伪造 profile
（覆盖 install/upgrade/enable/一致/跳过五类），断言方向翻转（`sourceCandidates` /
`defaultSourceProfile` 对 `web` 与 `desktop` 互为镜像）、差异计算、最高版本选择
（参考更高判 `upgrade`、当前更高进 `skipped` 且不进 `entries`、`^6.1.0` 与 `6.1.0` 视为等价、
预发布按 semver 排序、`link:` 不比版本）、`specFor` 各形态、安全围栏、
路由命中与不接管、无 `pluginManager` 时失败、逐条调用分派（`installBundle` vs
`setBundleEnabled`）、失败态不透传为 `complete`、`only` 过滤，以及夹具全程未被改写。
升级语义另有专项断言：仅 `upgrade` 条目调 `removeBundle`（install 条目不卸载）、
每个 upgrade 包的 `remove` 必须早于其 `install`、卸载失败后不再安装且文案含「未被改动」、
装新版本失败后按原记录回滚（断言两次 install 的 spec 顺序）、缺 `removeBundle` 时给出
可读原因而非抛 `is not a function`、以及仅有错误码（`already-installed`）时 `message` 非空。


## 安全审计（2026-09）

项目专属要点（完整清单见工作区根 `docs/audit-2026-09.md`，勿在此复制）：

- 已确认高危：host 服务监控快照携带完整进程 cmdline（凭据入快照，修复中）；client 服务监控卸载后轮询复活（修复中）；restore/unarchive 假成功（attach 失败只 warn、返回值忽略）；`locate().path` 父目录即会话独占目录的假设在上游 persistence backend 变化时会删错目录。已修复项：直写归档集合绕过 registry 串行器（上游 2026-09-12 公开 `unarchiveSession` 后优先走官方 API；storageDomain 回退改全量 state 展开——只写单字段冲掉 workspace 域必填校验、重启后 dsh 无法启动，issue #8，详见根 `docs/audit-2026-09.md` D4）。
- 升级脆弱性最重：React Fiber 私有字段、CSS-module 类名（`sessionRow`/`title`/`slot`）、aria 文案锚点、PROMPT_PROVIDER_NAME 精确文案匹配、`hot-mount` 的 `manifest.dsh.profile.bundles`/`parseSimplePatch` 私有形状。升版后按根文档「抗升级通用模式」逐项加探测与回退。
- 正面范例（保持）：`session-delete.ts` 的 `owner` + `isTrustedApiRequest` + `application/json` 纵深围栏、`session-menu.ts` 三级 ID 回退。
