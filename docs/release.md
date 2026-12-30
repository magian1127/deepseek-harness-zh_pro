# 发布流程

发布操作必须由用户审核并明确批准。自动化代理不得自行 commit、tag、push 或 publish。

## 1. 工作区检查

```powershell
git status --short
git diff --check
git check-ignore bin/dsh-zh.mjs lib/index.js scripts/build-client.mjs
```

要求：

- 没有意外生成物或无关改动；
- 根目录 `bin/`、`lib/`、`scripts/` 和生成验证脚本均被忽略；
- `src/bin/`、`src/lib/`、`src/scripts/` 和配置文件可见；
- 用户已有改动没有被覆盖。

## 2. 版本与文档

1. 更新 `package.json` 的版本。
2. **每次适配新的 DSH 版本后，把 `package.json` 的 `engines.dsh` 下界抬到本次适配依据的
   release tag**（例如 `>=0.4.0-alpha.1 <0.5.0-0`），并同步 `README.md` / `README.en.md`
   的环境要求与 `docs/behavior.md` 的区间说明。不抬门禁 = 适配未完成：npm / GitHub /
   tarball / `link:` / 手写 patch 行都只按这一字段判断，旧版 DSH 会继续安装新版插件。
3. 同步 `README.md` 与 `README.en.md` 版本徽章。
4. 用户可见行为变化同步双语 README 和 `docs/behavior.md`。
5. 架构、开发、排障或发布事实只更新各自权威文档，避免复制到其它文件。
6. 确认 `LICENSE`、repository、homepage 和 bugs 信息正确。

## 3. 自动化验证

```powershell
npm run typecheck
npm run build
node --check lib/client.js
node --check lib/index.js
node --check bin/dsh-zh.mjs
node verify-pairs.cjs
node verify-archive.cjs
node verify-cli.mjs
npm pack --dry-run --json
```

版本门禁另跑正负向（在工作区根执行；Node 22 用 DSH checkout 的 `npx tsx`）：

```powershell
$env:DSH_CHECKOUT = '<deepseek-harness 检出根目录>'
node scripts/check-engines-dsh.mjs deepseek-harness-zh_pro                          # 正向：退出 0
node scripts/check-engines-dsh.mjs --runtime 0.3.0-rc.1 deepseek-harness-zh_pro   # 负向：退出 1
```

`npm test` 可替代三条 verify 命令。检查 pack 清单至少包含：

- `lib/client.js`
- `lib/index.js`
- `bin/dsh-zh.mjs`
- `cordis.patch.yml`
- `verify-pairs.cjs`
- `verify-cli.mjs`
- `src/`、`tsconfig.json`、`tsconfig.client.json`、`tsconfig.tests.json`
- `lib/*.d.ts` 与 `lib/*.js`
- `README.md`、`LICENSE`、`package.json`

不得包含 `node_modules`、`.tsbuild`、临时报告、日志或本地 profile 文件；发布包中的
`src/` 用于源码审查和 Git 直接安装，运行时仍使用已经生成的 `lib/` 与 `bin/`。

## 4. 运行时冒烟

```powershell
node bin/dsh-zh.mjs status --profile web
(Invoke-WebRequest 'http://127.0.0.1:3080/').Content -match 'deepseek-harness-zh_pro'
# client 半边已组装的判据是 boot graph（/plugins/events 的 graph 帧）含本包 entry；
# /plugins/<包名>/client.js 一律 404，不是判据。
(curl.exe -N --max-time 3 http://127.0.0.1:3080/plugins/events) -match 'deepseek-harness-zh_pro/client\.js&rev='
```

client 改动由 DSH client HMR 自动换血（`clientModules.rebuilt` → `/plugins/events` SSE →
页面内替换），无需刷新页面即可检查：

- 设置页能显示增强设置；
- 中文/英文切换能正确应用和恢复；
- 统计、思考展开开关即时生效并能清理；
- 提示词设置可读取、编辑和切换目标；
- `system` 与 `user` 目标至少各完成一次真实模型请求验收。

## 5. Git 与版本标签

得到用户批准后才能执行：

1. 提交 `src/`、配置、锁文件和必要的项目元数据，不提交根目录 `bin/`、`lib/`、`scripts/` 或生成验证脚本。
2. 用 `git check-ignore bin/dsh-zh.mjs lib/index.js scripts/build-client.mjs` 确认构建产物仍被忽略。
3. commit message 必须全中文且以中文开头；英文术语只放在中文后的括号内。
4. 创建与 `package.json` 一致的版本标签。**标签必须为 annotated tag（`git tag -a`），且标签消息
   必须列出本版本相对上一版本更新了什么**（新功能、行为变化、修复；不写内部重构细节）。
   标签消息同时作为 GitHub Release 的说明底稿：推送到 GitHub 后用
   `gh release create <tag> --title "<中文标题>" --notes "<更新说明>"` 发布 Release，
   说明内容与标签消息保持一致。无更新说明的标签视为无效发布。
5. 推送分支和标签。

推送前再次核对远端、分支和标签，禁止覆盖历史或使用破坏性 reset。

## 6. npm 发布（可见交互终端 + 网页登录/一次性验证）

用户明确批准发布后，Git 侧（提交、注记标签、推送、GitHub Release）完成后执行 npm 发布。
**登录与一次性验证只由用户在浏览器完成，代理不要反复询问「登录了吗 / 点了吗」**，只负责
在可见交互终端发起命令、主动打开网页并轮询终端输出。完整通用流程（含本次 0.11.8 实测
时间线）另见工作区根仓库 `docs/npm-publish.md`。

1. 普通 `pwsh` 只读检查登录状态：

   ```powershell
   npm whoami --registry=https://registry.npmjs.org
   ```

   返回 `magian1127` 即可继续；若 `E401`，打开用户可见的交互终端（不要用非交互 `pwsh`）：

   ```powershell
   npm login --registry=https://registry.npmjs.org --auth-type=web
   ```

   终端打印登录链接与 `Press ENTER to open in the browser...` 时，向终端发送**空行（只按
   Enter，不要发空格或文字）**主动打开浏览器；之后轮询终端输出，直到出现
   `Logged in on https://registry.npmjs.org/.`，再用 `npm whoami` 确认账号。不要把登录链接、
   密码、验证码或 token 写入文档/聊天。若误落到 `Username:`/`Password:`，用 Ctrl+C 取消并
   重来，不要代输密码。
2. 另开一个可见交互终端（登录终端被用户输入后会转为用户控制，不能复用发送命令），在包目录运行：

   ```powershell
   npm publish --registry=https://registry.npmjs.org --access public
   ```

   命令先执行 `prepack`/构建/打包。进入一次性验证时终端输出
   `Authenticate your account at:` + `https://www.npmjs.com/auth/cli/<uuid>` 与
   `Press ENTER to open in the browser...`：同样**只发空行打开浏览器**，用户完成 2FA。
   继续轮询终端直到出现 `+ deepseek-harness-zh_pro@<版本>` 并回到 shell 提示符才算成功；
   `terminal_send` 后台任务因 `stdin_read` 返回不代表命令完成。
3. 非交互命令出现 `EOTP` 且链接被脱敏为 `***`（或 `E401`/`E404`）时，不要反复重试：
   回到可见交互终端重新登录/发布；发布成功前不要重复执行同一版本的 `npm publish`。
4. 发布成功后核对（刚成功时 registry 可能仍显示旧版本、版本端点 404，传播可能需要几分钟，
   属正常现象，不要因此重复 publish）：

   ```powershell
   npm view deepseek-harness-zh_pro version dist-tags --registry=https://registry.npmjs.org --json
   npm view deepseek-harness-zh_pro@<版本> version engines.dsh dist.shasum --registry=https://registry.npmjs.org --json
   ```

   确认新版本是预期的 `latest`，`engines.dsh` 与本次适配一致，`dist.shasum` 与发布输出
   一致。同一版本重复发布会被 npm 拒绝；应提升版本号，不能覆盖已发布版本。

## 7. 源码与发布包安装检查

在隔离目录分别验证以下两种输入，确保不依赖未发布的 TypeScript 开发依赖：

```powershell
# 仓库源码：安装时 prepare 自动构建，也可显式构建
pnpm install
npm run build
node bin/dsh-zh.mjs status --profile web

# 打包产物：确认 npm 包导出和 CLI 都可用
npm pack
npm install --prefix .tmp-install .\\deepseek-harness-zh_pro-0.9.0.tgz
node .tmp-install/node_modules/deepseek-harness-zh_pro/bin/dsh-zh.mjs status --profile web
```

完成后删除临时安装目录和 tarball，再进入下一节的 web profile 双通道检查。

## 8. 发布后安装检查

在隔离且可重置的 web 测试环境中分两轮验证，每轮结束后 remove 并恢复空状态：

```powershell
# 第一轮：官方持久通道
dsh plugin --profile web add deepseek-harness-zh_pro
# 在自然下一次启动或已验证的热通道后检查 status（代理不得主动重启 DSH）
dsh plugin --profile web remove deepseek-harness-zh_pro

# 第二轮：DSH 已运行、profile 为空时验证热通道
npx -y deepseek-harness-zh_pro install --profile web
# 检查 status
npx -y deepseek-harness-zh_pro remove --profile web
```

官方 add 应在**自然的下一次启动**后由持久 bundle 挂载；热安装应在当前进程收敛为单实例；remove 应清理依赖、
临时行和运行中条目。代理不得为此主动重启 DSH。详细排查见 [`troubleshooting.md`](troubleshooting.md)。
