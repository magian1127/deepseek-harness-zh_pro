# 行为契约

本文档是用户可见行为的权威说明。实现变化若影响界面、默认值、存储或模型请求，必须同步更新
本文档与 [`README.md`](../README.md)、[`README.en.md`](../README.en.md)。

## 适用范围

- 支持 DeepSeek Harness `>=0.4.1-alpha.1 <0.5.0-0`（`package.json` 的 `engines.dsh` 声明；DSH 在安装、profile 启动的 bundle 载入与 patch 行准入三处按它判定，低于 0.4.1-alpha.1 的版本会拒绝安装或加载本包）。每次适配新的 DSH 版本，插件都会同步抬高该下界——这是"旧版 DSH 不得安装新版插件"的唯一门禁。完整浏览器增强运行在 `web`；一次性无头任务使用 `headless` profile，需单独安装本 bundle。
- profile 共用 `${DSH_HOME:-~/.dsh}/settings.yaml`，所以无头模式遵循 Web 已保存的 `dsh-zh` Host 设置；它没有 Client，浏览器增强不进入无头模式。
- 无头模式没有额外日志约束；本插件处理自己的提示注入、DSH 官方工具/上下文，以及
  「网络搜索」的后端接管与 agent 作用域工具壳（headless profile 需单独安装本 bundle，
  详见「网络搜索」章）。
- 词典基线为 DSH 0.4.1-alpha.1：已按该版本复扫客户端 zh 词典（清理 `settings.agentPreset` 2 个死键与 6 个已被上游吸收的空转键，补充 `autoReview['auto.confirm.cost']` 的 token 术语替换）与模型侧提示词/工具说明（`run_code` 改为完整分段翻译保留 2KB `scoped-repl` 执行规则；`computer-use:dsh-cua` 覆盖 0.4.1 渐进披露 4 种短引流变体与非渐进披露长文哈希；同步 `session_search`/`session_event_search`/`subagent_fork`/`cua`/`tool:pty-panel`/`ui:deliverable-file-references`/`timeline:planning` 与 `timeline:state` 子代理 worker 版/`subagent:delegation` 5 句新原文；并将 `regimes` 持久化至 `globalThis` 且支持冷重启后按历史 `system/message` 恢复中文会话锁定）。其余没有对应条目的界面/段落仍按英文原样回退；每次升级按工作区根仓库的 `docs/zh-prompt-coverage.md` 用真实会话快照审计初始提示词与工具说明。
- Node.js 要求：`^22.19.0 || >=24.0.0`。
- 中文补全只在 Web 中文界面生效；其余 Web 界面增强在中文和英文界面都生效，只受各自开关控制，文案随界面语言切换。
- 提示词注入只受自身开关控制，与界面语言无关，默认关闭。
- 代理角色提示中文化、工具说明中文化与上下文注入中文化只受各自开关控制，与界面语言无关，默认关闭，只作用于新会话（老会话不重新注入）。

## 设置页顺序、默认值与存储

下表是设置页从上到下的唯一顺序。三张分组卡均复刻官方插件卡样式、默认收起，
并在 localStorage 中分别记忆展开状态。表格最下方是**置底操作栏**（`保存` / `还原`）：
所有设置改动先进入本地草稿——不改运行时、不写盘、不触发任何订阅者；点「保存」才
一次性提交（主机字段用一次 `configForms.mutate` 原子提交，界面设置用一次
`settingsStore.setMany` 写入），「还原」丢弃全部未保存改动。折叠卡片的展开状态、
API Key 录入/清除、插件同步动作属于操作或瞬时状态，不受草稿影响，仍即时生效。

草稿保存在**插件模块级 store**（不是设置分区的组件状态），因此**离开并重新进入
本设置分区、或对话进行中分区被宿主重挂载，草稿都仍在**——只有刷新页面、点「保存」
或点「还原」才清空。早期实现把草稿放在组件 `useState` 里，对话流式输出触发分区
重挂载时草稿会瞬间消失（表现为「对话中改任何设置都立刻跳回去」），该形态已废弃，
由 `verify-pairs.cjs` 的「分区重新挂载后草稿仍在」用例守护。

| 界面位置 | 设置与字段 | 默认值 | 存储 | 生效范围或边界 |
| --- | --- | --- | --- | --- |
| 平铺 | 中文补全 `zhComplete` | 开 | localStorage | 仅中文界面 |
| 平铺 | 代理角色提示中文化 `zhAgentPrompt` | 关 | `settings.yaml` | 新会话首次模型请求时锁定 |
| 平铺 | 工具说明中文化 `zhToolDesc` | 关 | `settings.yaml` | 新会话首次模型请求时锁定 |
| 平铺 | 上下文注入中文化 `zhContextInject` | 关 | `settings.yaml` | 新会话首次模型请求时锁定；替换注入会话历史的官方英文文本 |
| 平铺 | 网络搜索 `zhWebSearch` | 开 | `settings.yaml` | 点「保存」后生效；详见「网络搜索」章 |
| 网络搜索 | 搜索后端优先级 `zhSearchOrder` | `deepseek-search-api` → `zhipu-web-search-prime` → `dsh-zh-free` | `settings.yaml` | 点「保存」后生效；▲/▼ 调整，空列表 = 不接管 |
| 网络搜索 | 每查询返回条数 `zhSearchPerQuery` | 0 | `settings.yaml` | 点「保存」后生效；0 = 不接管（官方 8 条 + 轮询），1–50 = 分组保留 N 条 |
| 平铺 | 免 Key 网页读取 `zhWebFetch` | 开 | `settings.yaml` | 点「保存」后生效；详见「网页读取」章 |
| 网页读取 | 读取后端优先级 `zhFetchOrder` | `deepseek-fetch-api` → `zhipu-web-reader` → `dsh-zh-free-fetch` → `http` | `settings.yaml` | 点「保存」后生效；▲/▼ 调整，空列表 = 不接管 |
| 平铺 | 提示词注入 `zhPrompt` / `zhPromptText` / `zhPromptTarget` / `zhPromptOrder` | 关；文本为默认句 “始终用中文进行推理，并用中文输出你的思考过程。”；目标为 `system`；排序位置 100 | `settings.yaml` | 后续模型请求；目标可改为 `user`；排序位置仅在 `system` 目标下可见（-9999–9999，默认 100 = persona 之后） |
| 对话样式相关 | 自动展开最新思考 `thinkingAuto` | 开 | localStorage | 中文/英文界面 |
| 对话样式相关 | 默认展开行数与方向 `thinkMaxLines` / `thinkMaxLinesFrom` | 20；`latest` | localStorage | 0–200；方向可选 `latest` / `earliest` |
| 对话样式相关 | 展开模式 `thinkMode` | `button` | localStorage | 可选 `button` / `scroll` |
| 网络搜索 | 智能搜索按钮 `searchToggleEnabled` | 开 | localStorage | 关闭则输入框下方按钮完全不显示，主机侧也不做任何会话遮蔽 |
| 对话列表相关 | 自动归档旧会话 `zhAutoArchiveDays` | 7 天 | `settings.yaml` | 0–365；打开新建会话界面时评估，0 表示关闭 |
| 对话列表相关 | 查看已归档 `archiveViewEnabled` | 开 | localStorage | 中文/英文界面 |
| 对话列表相关 | 会话删除按钮 `deleteSessionEnabled` | 开 | localStorage | 关闭时多选菜单中的“批量删除”同时隐藏 |
| 对话列表相关 | 会话多选 `batchOpsEnabled` | 开 | localStorage | 空闲会话复选框及批量删除/归档菜单 |
| 服务监控 | 服务监控 `serviceMonitorEnabled` | 关 | localStorage | 中文/英文界面；关闭时面板不工作 |
| 服务监控 | 刷新间隔 `serviceMonitorIntervalSec` | 10 秒 | localStorage | 范围 2–300 秒 |
| 服务监控 | 自定义监控项 `serviceMonitorTargets` | 空 | localStorage | 每项 `{ name, host, port }`，最多 100 项 |
| 插件同步 | 参考 profile（请求参数 `source`） | 当前 profile 的另一侧 | 无（不持久化） | 只读参考 profile；同步动作本身由官方 pluginManager 写当前 profile |

localStorage 键为 `deepseek-harness-zh_pro:enhancements`；主机配置持久化在行 id `dsh-zh` 的
profile 行 config（DSH 0.1.7 起）。`configForms` 不可用时，四个模型请求中文化开关及自动归档字段不可写；
localStorage 中的界面增强仍可使用。

保存的提交顺序：先等主机字段的 `mutate` 被接受，再写入界面设置并清空草稿；主机拒绝或
传输失败时草稿原样保留、底栏提示「保存失败」，可再次点「保存」重试。改动回到已保存值时
该字段自动退出草稿，未保存计数随之减少。

## 中文补全

中文补全不会做任意页面翻译，只处理已知词典键和经过确认的硬编码文本：

1. `ZH`：必须整句重写的少量模板。
2. `ZH_PARTIAL` + `TERMS`：只替换上游原句中的目标术语，句子其余部分继续跟随上游。
3. 参数格式化：把时长、吞吐量和词元数量转换成中文格式。
4. DOM 文本层：只对已知整段文本或已知动态格式做精确/正则匹配，不改正文片段。

按「键名」跨命名空间兜底的通用词表（`ZH['*']`）**只在上游值不含中文时生效**：
`empty`/`error`/`status` 这类通用键名在多个命名空间里都是整句，兜底若不判上游是否已本地化，
就会把整句压成一个词（2026-09-23 修复前：`settings.plugins.empty`「本部署没有开放任何插件
视图。」被压成「空」）。

界面采用以下已确认术语；其中部分由插件改写，部分直接沿用上游中文：

| 原文 | 中文 |
| --- | --- |
| token / tok | 词元 |
| tok/s | 词元/秒 |
| LLM | 大模型 |
| TTFT | 首词元时间 |
| API Key / API key | 接口密钥 |
| Model ID | 模型标识 |
| agent / subagent | 代理 / 子代理 |
| plan mode | 计划模式 |
| Agent Team（团队动作按钮） | 代理团队 |

> 「代理团队」是**刻意**保留的用户偏好：上游官方插件卡把同一功能叫「智能体团队」，
> 本插件只译团队动作按钮上的英文 `Agent Team`，**不改动上游已有的「智能体团队」**。
> 同一功能存在两个中文名是预期状态（用户 2026-09-23 明确要求），不要当成不一致去「统一」。

`subagent → 子代理` 直接沿用上游中文；权限预设内置标签（仅可查看 / 可写入工作区 / 完全权限）与
confirm 文案自 0.1.2-alpha.2 起由上游本地化，本插件不再覆盖（跟随上游叫法），
只保留 host 下发的权限描述与斜杠命令说明改写；其余术语主要由 locale 补丁处理。
保留 Cordis、DeepSeek、TypeScript、命令名、文件名、快捷键和示例标识符。数量格式使用万和亿：
`12.2K → 1.22万`、`46.7M → 4670万`、`123.4M → 1.234亿`。输入框下方的上下文用量弹层
同样换算：`~15.2K → ~1.52万`、`~385K / 1M → ~38.5万 / 100万`（上游共享模板
`number.thousand` / `number.million` 在 `locale.translate` 参数层统一换算，标签、`~` 前缀与
百分比保持上游原文）。时长示例：
`48m48s → 48分48秒`、`2.4s → 2.4秒`。

**插件页与「智能体团队」按钮的文案属数据层**：官方插件卡片标题（`data-plugin-item="agent-loop"`
→「Agent 循环」）、卡片一句话描述（`plugins.item` 槽位 summary，如「控制 Agent 派发工具调用的
方式。」）、卡片标题按钮的 `aria-label`（「查看 Subagent」）以及团队动作按钮
（`data-team-action` 内的「Agent Team」）**都不在任何 locale 词典里**——它们由各官方插件以
数据形式提供（DSH 0.1.7 起插件配置表单由 schemastery `Config` 自动投影）。因此这类文案
**只能走 DOM 文本层的整段精确改写**（`dom-labels.ts` 的 `PLUGIN_ITEM_LABELS`），
`ZH`/`ZH_PARTIAL` 词典补丁对它们无效。原文以真实 GUI 的 DOM 快照为准，上游改字后需同步。

刻意保留的上游行为：

- `hint.goal.active` 中的 goal action 提示保持上游文本。
- Models 中 K/M 输入提示保持上游单位。
- 上游 0.1.2 已把 code 预设改名为 PTC 模式并补全中文（`presetPtcName`/`presetPtcDescription`）；
  按用户要求，本插件以整句覆盖把这两个键改为自定义叫法「程序模式」，描述中的
  「PTC 模式 SDK」同步译作「程序模式开发包」，不随上游措辞变化。
- plan 提示保留 `(/plan off)` 命令信息。
- trajectory 工具栏词典自 0.1.2-alpha.2 起由上游完整本地化（时长 / 展开所有轮次 等），
  本插件不再覆盖 trajectory 命名空间。
- 回答末尾的用量/耗时统计（TurnUsagePanel）由上游词典提供中文，模板中残留的
  `tok`/`token` 单元由本插件术语统一为「词元」；用量 pill 里的 `2.4M`/`15.8K` 缩写
  同步转为「240万」/「1.58万」（共享 `number.thousand`/`number.million` 模板在翻译层
  换算，直接传入的 K/M 字符串仍由 `message.turnUsage.count` 参数转换兜底），
  详细面板的精确计数（如 `2,400,000`）保持千分位原样。

## DOM 增强边界

中文补全的 DOM 文本层仅中文界面处理以下已知区域：

- 权限预设的 host 下发描述（内置标签自 0.1.2-alpha.2 起上游已本地化，不再改写）；
- `/compact`、`/goal`、`/feedback`、`/plan`、`/permission`、`/export` 的菜单说明；
- 斜杠菜单「技能来源」里 DSH 官方 shipped 技能的描述（`editing-cordis-compositions`、
  `cordis-plugin-development`，来自随部署分发的 SKILL.md frontmatter；用户自建技能
  不收录、原样保留）；
- 聊天区状态、工具行标题和轨迹视图标签；
- Models 设置页由提示词 settings 暴露产生的内部提供方目录行。

聊天统计行与流式思考 DisclosureRow 是布局/交互增强，中文和英文界面都按各自开关生效。

普通 DOM 变化只扫描新增或变化子树；设置或语言变化时全量重放。切换英文时，中文补全
的文本改写按反向表还原；关闭对应开关或卸载插件时，插件会恢复文本、样式、隐藏状态、
自动展开状态以及被折叠的思考正文。

## 代理角色提示中文化与工具说明中文化

两个独立开关（`zhAgentPrompt` 代理角色提示中文化、`zhToolDesc` 工具说明中文化），
默认关闭，存于 `settings.yaml` 命名空间 `dsh-zh`，与界面语言无关（同「提示词注入」）。
0.11.4 起两条接缝分工不同（实现见 `docs/development.md`）：

- **段落级**（persona、系统段落、`tool:*` 指引段、`tools:*`）在官方
  `system-prompt/assemble` 装配瀑布内部改写，因此会**写进会话历史**：开关打开时，老会话
  的 system prompt 会出现一次 replacement 更新，之后新会话直接是中文。0.11.3 及更早的
  「装配返回后再改」在 DSH 0.2.3 上不进入请求，属于静默失效。
- **工具说明级**（工具 schema 的 description）仍只改写发往模型的请求，不写历史。
- 两者都不注册模型工具。**minimal preset（`complete: true` persona）**：官方在装配后用
  瀑布前捕获的副本恢复唯一段，段落级中文化对该会话不生效（启动时提示一次），工具说明
  不受影响。

- `zhAgentPrompt`：默认代理（standard / ptc / minimal / cordis）在组装后按精确英文原文换成中文；保留 `{{model}}` 等动态占位符，自定义 persona 不匹配则原样保留。
  DSH 0.2.1 起三个 web preset 的 persona 统一为同一句短文本（cordis 旧版长文 persona 已删除）；persona suffix 各 preset 均不再设置，`deployment:persona-suffix` 规则仅覆盖自定义部署显式配置的英文 suffix。
  DSH 0.2.3 起 persona prefix 追加第二句「You help the user customize DeepSeek Harness itself.」，0.11.5 收录**两句版本**（旧的单句匹配键保留，老会话/旧宿主仍能译）。
  **`{{cwd}}` 例外（DSH 0.2.1 破坏性变更）**：0.2.1 移除了内置 `{{cwd}}` 提示词变量（工作目录改由 working-directory 服务以 user-role context 提供），而 `renderPrompt` 对未注册变量是**抛错**、不是跳过，因此任何写回请求的 `{{cwd}}` 都会让该会话的每个模型请求在准入前失败。本插件据 `assembly.variables` 里有没有 `cwd` 提供者分流：有提供者（老运行时或第三方注册）仍译成中文句并保留占位符；无提供者（0.2.1 常规部署）**清空**该句——原文照抄同样会被拒，而目录信息已由 working-directory 服务的 context 给出，清空不丢信息。匹配键本身仍含 `{{cwd}}`：它是用来认出部署里那句英文原文的，不会被写进 prompt。
  同时替换系统级官方段落：`harness:identity`、`harness:source`、`app:web-surface`、`context:file-reference`、`ui:deliverable-file-references`。
  `harness:source` 与 `app:web-surface` 各有两个变体：0.1.x 形态把检出路径 / GUI URL 内联在段落里（动态值提取后拼入译文），0.2.1 起这些值搬进了同名运行时上下文、段落文本改为「值由 runtime context 给出」——两种形态都能翻译，因此老会话已 admitted 的旧段落不会被漏掉。
- `zhToolDesc`：注入模型请求的工具说明按工具名替换为**DSH 官方工具**的中文版本，同时把
    system prompt 里的官方工具指引段落（`tool:*` sections）替换为中文。段落覆盖：
    `tool:read` / `tool:write` / `tool:edit` / `tool:apply_patch`（DSH 0.2.3-alpha.2 起
    `apply_patch` 默认跟随 `edit` 出现在会话里，0.11.4 补上译文）/ `tool:glob` /
    `tool:grep` / `tool:pwsh` /
    `tool:jobs` / `tool:pty` / `tool:pty-panel` / `tool:schedule` / `tool:lsp` /
    `tool:web_search` / `tool:web_fetch` /
    `tool:goal` / `tool:ralph` / `tool:subagent` / `tool:subagent_fork` / `tool:workflow` /
    `tool:session-query` / `tool:structured_output` / `mcp-resource-servers`（MCP 服务器
    名字列表按分段替换，运行时数据原样保留）/ `team:policy`（Agent Teams 的协作策略，
    Lead 与 teammate 各注册一份；2026-09-23 补齐，此前被误判为第三方段落而整段英文）、
    `plan:policy`（计划模式
    策略；该文本来自 preset 配置，仅与 shipped 原文逐字一致才替换，复制后改写过
    的自定义 preset 不受影响；非计划模式下该 section 为空、原样保留不注入）、
    `tools:ptc-only`（PTC 模式的执行器收敛声明，非 PTC 会话为空段、不注入）与
    `tools:sdk`（PTC 模式「Writing code for run_code」段落：固定说明模板分段替换为
    中文；逐工具块的 description 段落复用工具说明译文表，参数 JSDoc 注释走
    `SDK_PARAM_DESC_ZH` 精确词典；TypeScript 类型签名保留英文，见「已知限制」）。
    工具名与参数名保持不变。**以 DSH 官方工具为主**：段落与工具描述都带官方
    特征片段守卫（`TOOL_MATCH` / `TOOL_FLAVOR_DESC_ZH` / `match`）；第三方插件在
    Agent 作用域注册的同名阴影——hashline 替换的 `tool:read`/`tool:edit`、智谱替换的
    `tool:web_search`、以及本插件网络搜索功能注册的 `web_search` 工具壳与
    `tool:web_search` section——描述的是另一套机制、不含官方特征片段，因此保持原样，
    不会被按名盖回内置旧版。判定标准是「**由谁注册**」，与包名是否含 `experimental`
    无关：`team:policy` 由官方包 `@deepseek-ai/dsh-experimental-tool-agent-team` 注册，
    因此收录。同一工具名的多种官方描述逐 flavor 翻译：极简模式的
    persistent `pwsh`/`bash`（包默认与 preset 覆盖两套文本）、`str_replace_editor`
    默认描述、PTC 模式 `run_code` 的 TypeScript/Python 两语言描述；Agent Teams 的
    `send_message`/`list_agents`/`interrupt_agent`/`wait_agent` 与 subagent-control
    的内置工具**重名但描述不同**，也走 flavor 分派，Team 会话与子代理会话各取对应译文。
    对**动态拼接**的官方描述（`subagent` / `subagent_fork` 按 provider 是否
    continuable、是否启用模型选择、是否有 route defaults 追加不同尾句；
    `tool:subagent` / `tool:subagent_fork` 段落内嵌排序后的可见工具名列表）
    改用**分段替换**：固定句式逐段换中文，随条件变化的段与动态工具名原样保留。
    DSH 0.2.3 把这些尾句改写成「立即返回子代理 name + 仍在线时自动投递完成通知
    （通知含最终答案，除非子代理结束前发过消息）」，`tool:subagent` /
    `tool:subagent_fork` 段落又在中间插入 `The concurrency limit of all the subagents
    is ${n}.`：数字随部署的并发上限变化，因此另有**正则分段**（`pattern` + `$1`）保留
    原值，旧版 id 版尾句仍留在表里兼容老宿主。MCP 段落的 replacement / retirement
    通知（`The earlier instructions supplied by MCP server "x" no longer apply.`）同理
    按正则分段中文化——这两个字段不进 `text`，只改 `text` 会把这句英文留在会话里。
    词典另补齐了 **21 个此前完全没有键**的官方工具（`im_*`、`stagehand_*`、
    `document_*`、`list_session` / `list_workspace`、`session_send_message`、
    `subagent_oar`）：它们不是 0.2.3 新增，只是长期漏收，模型请求里一直是整段英文。
    实测覆盖 standard / ptc / minimal 与 cordis；上述官方段落均按匹配规则换中文；minimal 的 complete persona 仍只含中文 persona。
    0.11.5 起，默认 profile 中实际出现的少数第三方文本（`codex_*` 三个工具、
    `mcp__codegraph__codegraph_explore`、`mcp:codegraph` 服务器说明）也按同样的
    **精确特征片段**收录：上游文本一变就回退英文，不会半中半英，也不会按名盖住
    同名的第三方阴影。这是对「只覆盖官方工具」的有限放宽，不是普遍承诺。

**2026-10-15 对齐 DSH 0.2.1-alpha.3**：本次升版补齐的官方工具说明包括`create_worktree`、`working_directory`、`terminal_open`/`terminal_send`/`terminal_read`/
`terminal_signal`/`terminal_close`/`terminal_list`、`session_search`/`session_event_search`/
`session_trace`/`session_event_trace`/`session_event_read`、`schedule_create`/`schedule_list`/
`schedule_update`/`schedule_delete`、`plugin_manager`、`list_mcp_resources`/
`list_mcp_resource_templates`/`read_mcp_resource`（此前均整段英文）；同时按上游新原文
重译了描述被改写的 `subagent`/`subagent_fork`（改为动态拼接：立即返回 id、continuable
后端用 `send_message` 报告结果）、`send_message`/`interrupt_agent`/`list_agents`（内置短
句式）、`ralph`、`wait_agent`（mailbox→message）、Team 版 `send_message`（去掉 durable）、
`run_code` 两个语言 flavor、`tools:sdk` 的 TS/Python 模板（参数顺序改为
`description`/`code`，输出条目改写）、`tool:read` 段落（`cat, sed, head, or tail`）、
`team:policy`（同伴消息句与发送语义改写）、`plan:policy`（首句改为「用户通过
exit_plan_mode 批准」）。第三方插件注册的工具当时不纳入中文化匹配（0.11.5 起对
默认 profile 中实际出现的少数条目按精确特征片段收录，见下文）。

**2026-10-18 补全（0.10.2）**：本轮修的是「0.2.1 下仍然漏出英文」的三类残留。
- 补齐此前完全未收录、一直以英文发给模型的三个官方工具：`lsp`（查询语言服务器做代码
  导航）、`plugin_market`（只读的插件市场索引/包/版本查询）、
  `load_workspace_dependencies`（随附 Python 与库目录的绝对路径）。
  其中 `tool:lsp` 段落早已汉化，缺的只是**工具描述**这一层。
  译文中 `operation` 的四个枚举值（`goToDefinition` / `findReferences` /
  `goToImplementation` / `hover`）、`line` / `character` 参数名、`UTF-16`、
  `list_versions`、`plugin_manager install_bundle`、`target` / `registry`、第三方
  Python 库名、`PATH`、`pnpm` 一律保持原文。
- 补非持久 `bash` 的兜底译文：standard / ptc / cordis 三个 web preset 在 POSIX 平台
  挂的是 `@deepseek-ai/dsh-tool-bash`，其描述由 `bashDescription()` 生成；此前 flavor
  表只覆盖持久版（`*-persistent`）的两套文本，因此 POSIX 平台的标准会话里 `bash`
  说明一直是英文。译文保留 `bash -c`、`$DSH_*`、`${VAR:?}`、`workdir`、`cd` 等标识符。
- 修正两处**审计口径**问题（不是译文问题）：`TOOL_DESC_ZH` 里 `pwsh` 那条是 4 空格
  缩进，而审计脚本的键名正则写死 2 空格，导致 coverage 误报 `pwsh` 未覆盖；
  `bash` / `pwsh` / `str_replace_editor` 由 flavor 表（而非 `TOOL_DESC_ZH`）分派，
  按「任一表分派即已覆盖」才算正确。这两处修正后审计脚本报
  「词典未覆盖的官方工具: 0」。

**2026-11-28 补全（0.11.5）：DSH 0.2.3 新增段落与工具**

- **persona**：0.2.3 的 standard / ptc / cordis persona prefix 在旧句后追加
  「You help the user customize DeepSeek Harness itself.」；0.11.5 收录两句版本，
  旧的单句匹配键保留（老会话与旧宿主仍能译）。
- **新增系统段落**：`timeline:planning`（timeline bundle 的规划指导段）、
  `computer-use:dsh-cua`（CUA 工具指引段；0.2.3 时收录 **Windows 版**并以
  首句守卫，其它平台保持原文；0.4.0 已改按整段哈希守卫的两份 Windows 变体，
  见 `development.md` 的 0.4.0 记录）、`mcp:codegraph`（codegraph MCP 服务器说明，逐段
  替换，**保留**服务器尾部动态追加的版本提示）。
- **新增工具说明**：`timeline_tree` / `timeline_tasks` / `timeline_pull` /
  `timeline_read` / `timeline_reply`、`cordis_inspect`（0.2.3 取代
  cordis_inspect_list / cordis_inspect_query）、`enter_worktree` / `exit_worktree`
  （取代 create_worktree / working_directory）、`cua_run_code`；以及默认 profile
  里出现的第三方 `codex_image_generate` / `codex_sketch` /
  `codex_subscription_preferences` 与 `mcp__codegraph__codegraph_explore`。
- **当时的守卫**：所有条目要求原文含精确特征片段；上游改版即回退英文，不会半中半英。
  实测（2026-11-28，0.2.3-alpha.3）：某个标准会话的首条 system/message 里 30 个段落
  只剩 codegraph 版本提示是英文（动态信息，刻意保留），67 个工具说明全部为中文。

**2026-10-18 修复（0.10.3）：两类「提示词没汉化 / 错乱」的根因**

用户反馈「系统提示词里的一部分没有汉化，要么有错乱」。实跑核对后确认是**两个不同
机理**，症状与修法都不同：

- **错乱 = 分段替换的 `en` 片段已过期**。分段替换是「拿英文原文片段做字符串查找、
  命中就换成中文」，上游删句或改词时旧片段会**静默失效**——前半段翻成中文、后半段
  英文原样留下，得到中英混杂的句子。这比整段英文更难发现（用户看到的不是「没翻译」，
  而是「翻译坏了」）。
  本轮命中三处：
  - `tool:subagent` / `tool:subagent_fork`：0.2.1 删掉了
    `When only waiting for their results remains, end your turn instead of
    sleeping or polling; the next result starts a new turn.` 整句，旧 `en` 带着它 →
    只翻前半。现在译文与 `en` 都只到 `…continue useful work while they run.`。
  - `tools:sdk`：上游把参数顺序从「`description`, … and `code`」改成
    「`code`, … and `description`」，并把首段与「Inside the program:」拆成
    **`function-body` / `repl` 两种 programFormat 各一份**（差别是程序体说明与
    第 4 个输出条目）。旧表是 description 在前的单份版本 → 这三段整段不命中、
    300+ 字符英文残留。现在两个分支都收录。
  - 旧 `tool:read` 的**译文**也带已经不存在的内容（见下条）。
- **未汉化 = `match` 守卫过期**。守卫是「原文必须包含这个特征片段才替换」，
  上游改词后守卫失配，`localizeSections` 会**整段跳过**，该段保持英文：
  - `tool:read`：0.2.1 把 `cat, sed, head, or tail` 收窄成 `cat`，整段守卫失配 →
    一直是英文。译文也同步删掉 sed/head/tail。守卫取**官方全文**而不是只到破折号
    的短片段：hashline 开启 `replaceBuiltinEdit` 时注册的同名阴影 `tool:read` 以
    `Use the ${readToolName} tool — not shell commands like cat — …` 开头，短片段会
    把第三方阴影也盖成官方译文（本项目「不按名盖第三方段落」的核心原则）。
  - `team:policy`：上游把首句截短为 `Agent Teams is available in this session`，
    删掉了 `, but create teammates only when the user explicitly asks to use Agent
    Teams or teammates.` 这半句约束。**译文同步删除该句**：在 0.2.1 源码树内搜
    `create teammates only when` / `explicitly asks to use Agent Teams` 均无结果，
    teammate 创建的唯一硬门禁是运行时的 `only the Team Lead can create teammates`
    （那是「谁能创建」，不是「何时该创建」）。保留一条官方已不存在的使用时机约束，
    会让模型遵守比官方更严的策略，也与英文原文不一致。
- 两处**审计脚本自身**的误报（不是产品问题，已修正脚本口径）：`tool:workflow` 的
  段落文本是模板 `` `Use the ${toolName} tool ONLY when …` ``（`toolName` 默认
  `workflow`），`mcp-resource-servers` 的文本用 `+` 跨行拼接——两者按源码字面搜索
  都永不命中，必须**按模板重建渲染后文本**再判定。`team:policy` 的守卫是独立常量
  `TEAM_POLICY_MATCH`，旧脚本正则提不到还会崩溃。修正后这两条 guard 确认仍然有效，
  无需改动。

**通用守卫测试（本轮最重要的产出）**：逐条断言只能守住「已经想到的地方」，而上游
每次改版都可能让某条 `en` 静默失效。`src/lib/english-residue.ts` 提供一条**与清单
无关**的判据：对任何汉化结果，断言其中不存在「连续英文句子片段」。判据要求**三重
同时成立**——片段 ≥20 字符、以空格分词且至少 3 个含字母的词、**且至少含一个英文
功能词**（`the`/`a`/`is`/`to`/`and`/`you` …）。第三条是关键：必须保留的标识符序列
（`update_goal action resume`、`plugin_manager install_bundle`）、产品名
（`DeepSeek Harness Web GUI`）、工具名顿号列表都不含功能词，因此不会误报；而任何
真正的英文句子必然含。判前先剥离围栏代码块、行内代码、markdown 链接、`[方括号标记]`
与标题行（这些位置本来就该是英文）。`verify-cli.mts` 用它跑完整装配后的全部官方
section 与全部已翻译工具描述，并附带正负样本自证（判据被放宽到永不命中时会失败）。
局限：判据只认「句子」，不认孤立单词——`inactive` 这类单个英文词夹在中文里属于术语
统一问题，靠逐条断言与人工复核，不靠本判据。

**2026-11-15 对齐部署版 0.2.2-rc.3：特征片段再次过期（9 个工具 + 3 处段落）**

DSH 连续升级后用户反馈「提示词和工具介绍又出现很多英文」。按**运行中的部署包**
（`app.asar` 里的 `@deepseek-ai/dsh-*`，不是工作区 checkout——两者文案已经不同）
逐条比对，确认仍是同一类失效：`TOOL_MATCH` 特征片段与 `section match` 守卫过期，
`localizeTools` / `localizeSections` 整条跳过。补齐内容：

- 工具说明（特征片段过期、整条英文）：`list_agents`（描述改为「完整子代理树」长文）、
  `wait_agent`（改为 subagent-control 的「输入等待」版；Agent Teams 版移入
  `TOOL_FLAVOR_DESC_ZH` 按 flavor 分派）、`list_subagent_models`（首句改为
  "Inspect the routes available…"）、`schedule_create` / `schedule_list`
  （口径由 reminder 改为 scheduled task）、`schedule_edit` / `schedule_view`
  （工具集由 update/delete 改为 edit/view，按新名收录）。
- 工具说明（此前完全未收录）：`user_terminal_list` / `user_terminal_read`——
  只读用户自己在侧边栏开的终端，与可读写的 `terminal_*` 不是同一组。
- system 段落：`tool:read`（部署版又把 `cat, sed, head, or tail` 加回并列，后半句
  改为 `read a line range or continue a large file`）、`tool:subagent`（上游把
  `When only waiting…`、`Collect the subagent results…` 与 Bash 协作段重新加回模板，
  只翻前两句会留下整段英文）、新增 `tool:pty-panel`（终端面板交互约束）与
  `tool:schedule`（定时任务管理授权句）。

**诊断**：`/dsh-zh/api/diagnostics` 新增 `localeSync`（`runs` / `lastAt` / `tools` /
`englishTools` / `skipped`）。排查「又出现英文」的第一步是看 `runs` 是否递增：
不增说明改写器没进链（宿主换了 assemble 实现、或包装被顶掉）；在增而
`englishTools` 里仍列着名字，才是字典/守卫失配。第三方工具（`codex_*`、`mcp__*`）
按设计始终英文，会出现在该列表里，不是缺口。本机实测：同一请求 60 个工具里
只剩 4 个第三方工具为英文。

**教训（与 10-18 同一结论的第二次验证）**：核对官方文案必须以**部署包**为准。
本轮 `dsh-v0.2.2-rc.3` 的 release checkout 与运行中的 `app.asar` 在 `tool:read`、
`session_search`、`load_workspace_dependencies` 等文案上已经不同——只对着 tag 读源码
会得出「守卫仍然有效」的错误结论。


**新会话生效、老会话不重新注入**：以会话是否产生过模型输出（`assistant/message`）
判定新旧（历史事件按旧版 `session.events` → 当前版 `session.snapshotEvents()` → `log`
回退读取，见「提示词注入」的去重说明）。会话首次模型请求时按当前开关状态锁定语言
（中文或英文），锁定后开关翻转不再影响该会话：老会话永不改为中文，已锁定的新会话翻
开关后保持中文。
实现方式：在 `systemPrompt.assemble` 返回后原地改写最终 assembly 的 persona 与工具
说明（complete persona 的 preset 同样生效）；开关全关或设置服务不可用时零改动。
任何改写失败只告警一次并返回原内容，不阻断模型请求。

## 上下文注入中文化
开关 `zhContextInject`（默认关闭，`settings.yaml` 命名空间 `dsh-zh`，与界面语言无关）。
与前两个中文化开关「只改写发往模型的请求内容」不同，本开关是**注入源头替换**：
DSH 注入会话的官方英文上下文在 `agent/pre-step` 阶段、进入会话历史之前被换成中文，
因此 GUI 上下文卡片、会话日志与模型请求三处一致显示中文。中文文本会持久化进
会话日志；关闭开关后新注入恢复英文，已写入的部分按官方行为保留。

覆盖范围（只处理 DSH 官方注入，用户消息与第三方插件消息绝不动；未匹配的模板行
与整块未知文本原样保留英文）：

- **工作区指令帧**（`<system-reminder>` 包裹的 AGENTS.md/CLAUDE.md 注入）：引入句、
  基线替换句、空基线句、截断提示句、`Instructions from:` / `Additional instructions
  from:` / `Instructions removed:` / `Updated instructions from:` 行及其说明句、
  字节预算标记（含 omitted/truncated 明细）。指令文件正文是用户内容，保留原文。
- **skill 目录帧**：首句、目录更新句、尾部两段说明、空目录与替换目录的全部说明句。
  目录条目行（skill 名称与描述）是作者内容，保留原文。
- **运行时上下文**（systemPrompt contexts + 头部行）：文件策略（read-only /
    workspace-write / danger-full-access，动态工作区路径保留）、审批策略（ask / never）、
    子代理委派声明、当前工作目录（`working-directory:current`，动态路径保留）、
    Agent Teams 身份行（`team:identity`：Lead 与 teammate 两种形态，动态名字保留）、
    subagent 身份行（`subagent:identity`：root / subagent 两种身份头、`send_message`
    与 `list_agents` 指引、Team 模式下省略的结果汇报行、root 不可用降级句；动态名字保留）、
    委派深度用尽声明（`tool:subagent:depth`，动态工具名与数字保留）、
    实现检出目录与 GUI URL（0.2.1 起 `harness:source` / `app:web-surface` 的值从段落
    搬到这里，动态路径 / URL 保留）、timeline 插件的两个 context（`timeline:state`
    的任务树 JSON、`timeline:maintenance` 的进度检查提醒——只翻标题前缀与提醒句，
    JSON 结构原样保留），以及快照引导句与清空行（形态与翻译边界见下）。
    未收录的未来 context 保持英文。
- **审批策略切换通知**：`The approval policy changed from …`（策略名 ask/never 保留）。
- **压缩检查点前言**（会话历史中的 replacement 消息）。`<compacted-summary>` 标签与
    摘要正文保留。
- **计划模式切换通知**：进入计划模式 / 切回默认模式两句。
- **动态 Cordis 插件通知**：激活成功 / 被拒绝 / 失败、手动运行结果、Client UI / Host
    handler / guard 失败通知的框架句与行动句（错误详情、`currentPackageId:` 等字段行
    保留原文）。0.2.1 起插件标识统一为 `<pluginId>/<packageId> (<runId>)`、失败行动句
    由「Inspect the failed Package…自主重试」改为「Report … to the user; … through the
    Cordis panel」，两条路径都能翻译；创作模式（`@pluginId` 引用注入）已随上游移除，
    对应规则一并删除。
- **定时提醒注入**：两条不可信提醒内容说明句（`[SCHEDULE REMINDER]` 标记与
    `*_json:` 字段行保留）。
- **后台子代理结束通知**（`subagent-settled`）：完成（continuable 与非 continuable
    两种形态）、被停止、输出空间用尽、拒绝任务、失败、异常结束，以及「其结束消息：」/
    「它没有留下结束消息。」/ 结构化结果前缀。相邻代理转发消息（`agent-message`）的
    消息头也翻译，正文保留。
- **时间上下文**（`time-context`，`@deepseek-ai/dsh-time-context` 以
    `source.kind = 'time-context'` 注入的独立 user 消息，**不是**运行时上下文快照）：
    采样行（`Time sampled while preparing turn N, step M: …`）、浏览器时区的三种形态
    （resolved 单时区 / mixed 多时区 / missing 不可用）、以及距此前基线的间隔行。
    基线的两个取值（`model-visible message` → 「模型可见消息」、`step context` →
    「步骤上下文」）与两个状态词（`unavailable` → 「不可用」、`mixed` → 「混合」）
    一并翻译；而**时间戳（含括号内 IANA 时区名）、时区名本身、时长（`1d 2h 3m 4s`）、
    `mixed` 后的 JSON 数组都是数据，原样保留**。
> 该包在 0.10.2 之前未进入注入来源白名单，整条消息被当作未知来源放行——这是提示词里
> 「Time sampled…／Browser time zone…／Elapsed since…」三行长期保持英文的根因，
> 不是词典缺条目。

**快照引导句与去重边界**：运行时上下文的引导句由上游投影层硬编码拼接，官方渲染侧永远
是英文——0.2.2-rc.2 起是 `<system-reminder>` 包装内的
`The following information describes your current session:`（首条）与带
`It replaces earlier versions of this context…` 的替换变体；更早版本是
`Current runtime context. This snapshot supersedes …`，清空行两版一致。本开关按整行
锚定翻译它们（历史文案保留以兼容旧会话）。引导句**不进 `source.sections`**，而去重只
比较 sections，因此翻译引导句本身不会引起额外快照。真正决定「会不会每步多一条」的是
**传入的 sections 是否与落盘的中文 sections 一致**：0.11.1 在 dsh 0.2.2-rc.2+
上沿用了旧的双参投影包装，比较基准被绕过，表现为「每个 step 多一条内容重复的快照」
（issue #15）；当前版本按实参形状自适应两种投影契约，快照内容不变就不再追加新消息。

**「每次对话都多一条 `上下文注入 runtime-context`」的成因**：快照写入是 append 语义，
只在 sections 与上次落盘值不同时追加一条覆盖式快照，因此**每轮都出现一条不等于重复
注入**——装了 `@deepseek-ai/dsh-timeline` 的 profile 会注册两个几乎每轮都变的 section：
`timeline:state`（turn-start 用任务树 JSON 刷新，任务进度一变就变）与
`timeline:maintenance`（连续多步未保存任务树时出现、保存后消失，各算一次变化）。
判别方法是看条数与 step 数：正常会话是几十步对应几条，0.11.1 的失配则是接近 1:1
（issue #15 现场为 66 步 50 条）。本插件不抑制这类追加，因为压制它就得改写官方
section 正文，会让模型看到与任务树不一致的状态。

**0.2.1 起快照正文在哪里翻译（重要更正）**：上游 `agent-loop` 在 `step()` 里遇到
`decision.messages` 中 `source.kind === 'runtime-context'` 的消息时，**只把它当作
「本步需要快照」的信号**，真正写入历史的是
`systemPrompt.refreshContext(assembly, …)` 按注册 provider 原文重建 contexts、再由
`RuntimeContextProjection.project()` 渲染出的**另一条新消息**。因此在
`agent/pre-step` 里改写旧消息的正文永远不会进入会话历史——这正是旧版本「头部译了、
正文仍英文」的根因（早期文档曾记成 pre-step 已覆盖，与运行版
源码不符）。现在快照改在投影层翻译，`source.sections` 的逐段归属文本一并更换，
GUI 上下文卡片与模型输入保持一致。

投影包装必须同时适配两种宿主契约：0.2.2-rc.2 起是单参 `project(sections)`
（比较基准由实例内部的 `retained.sections` 持有），更早版本是双参
`project(current, sections)`（比较 `retained.text`）。两种都识别不了时，该会话的快照
**整链路保持英文**、沿用官方去重——不采用「跳过投影包装但继续翻落盘侧」的做法，因为那会
让比较基准与落盘内容不一致、每个 step 追加一条快照。

同理，**比本插件更外层注册的注入**（典型是 `@deepseek-ai/dsh-time-context`：它
以 `prepend: true` 注册，且在自身 `next()` 返回**之后**才追加消息，preset 又在
agent 创建时才挂载）不会出现在本插件 `next()` 的返回值里。这类漏网注入由
`Session.append` 接缝兜住，保证落盘历史与模型输入一致。tmux 终端上下文快照
同样走该接缝；`<available_skills>` 目录条目（skill 名称与描述）、
`<skill_content>` 正文、指令文件（AGENTS.md 等）正文、压缩摘要正文、标题生成等
辅助调用的内部指令均为作者/用户/程序内容，按设计不翻译。

**生效语义**：与前两个开关共用会话语言锁定（regime）——会话首次请求时按当前开关
状态锁定，老会话永远保持英文，锁定后翻转开关不影响该会话；regime 表为进程内存，
进程重启后重建（重启前已锁定的中文会话继续按官方行为携带历史中的中文注入，新注入
回到当时的开关状态）。实现为三条互补路径：**快照投影包装**（渲染即中文，0.2.1 起的
主路径）+ **`Session.append` 接缝**（兜住链序之外的注入）+ **pre-step `prepend: true`
行级替换**（覆盖链内官方注入），另有共享 assemble 管线改写 contexts 作为 0.1.x
兼容路径。任何改写失败只告警一次并沿用原文，不阻断模型请求。

## 智能搜索开关

分两层：**设置页总开关**（这一功能要不要装）与**按钮的会话级开关**（这个会话要不要搜索）。

### 设置页总开关（`searchToggleEnabled`，默认开）

设置 → 增强设置 → 「网络搜索」卡片里的「智能搜索按钮」一行。

- **开**（默认）：输入框下方工具行显示按钮，按钮与会话逻辑正常工作。
- **关**：**完全不显示按钮，相关代码也不加载、不执行**——槽位条目被撤销（组件
  永不渲染）、注入的样式表被移除；主机侧同时**撤销全部会话遮蔽**（`tools.restrict`
  全部释放、会话表清空），此后任何会话都不再被干预，工具壳也不再按会话跳过。
- 切换**即时生效**，无需重启：客户端订阅该设置，翻转时只做挂载/卸载。
- 为什么主机也要跟着撤销而不是只隐藏按钮：用户可能在关掉按钮前已经关过某些会话，
  那些遮蔽仍挂在活着的 Agent 上。只隐藏按钮会留下「按钮没了、但这个会话确实用不了
  搜索」且无入口恢复的死角。关闭总开关期间收到的会话级写入一律忽略（此时按钮不存在，
  写进来的值没有界面来源）。

### 按钮的会话级开关（`conversation.input.left` 槽位）

输入框下方工具行里的一个胶囊按钮（排在项目级 MCP 按钮之后），文案与地球图标同
DeepSeek 网页版的搜索开关，尺寸与字重对齐同行的「权限」触发器：

- **选中（开）**：文字与图标用品牌蓝 `--dsw-alias-state-business-primary`
  （浅色 `rgb(65,118,230)`／深色 `rgb(122,170,255)`）；
- **取消（关）**：回 `--dsw-alias-label-secondary`，即旁边「权限」按钮本身的文字色。
- **悬浮**：鼠标移上去出现与权限按钮同款的浅色底（`--dsw-alias-interactive-bg-hover`）；
  键盘聚焦有官方同款蓝色聚焦环；无会话（首页输入框）时禁用并变暗。

> ⚠️ 开启态**不能**用 `--dsw-alias-brand-primary`：该令牌在浅色主题下等于
> `--dsw-static-neutral-bluish-1000` = `rgb(15,17,21)`，与 `--dsw-alias-label-primary`
> **完全同值**，会让开关前后肉眼毫无差别（2026-10-23 实测踩过）。

- **默认选中**：新会话、首屏输入框（尚未建立会话）都按开启显示。
- **语义是整会话下线**：用户点击取消后，该会话同时失去两样东西——
  1. **工具注入**：`web_search` 与 `web_fetch` 不再出现在该会话的模型工具表；
  2. **提示词注入**：官方 `tool:web_search` / `tool:web_fetch` 说明段不再注入模型请求。
  两者由**同一个机制**实现：主机在 `agent.ctx` 上调用
  `tools.restrict({ deny: ['web_search','web_fetch'] })`，而官方这两条说明段的
  `text` 是「按该作用域工具可见性求值」的函数（不可见即返回空串），渲染器会丢掉
  空段。因此不需要也不应该另注册一份同名空段去覆盖官方段。
- **按会话独立**：关闭 A 会话不影响 B 会话；状态存 localStorage
  （键 `deepseek-harness-zh_pro:search-toggle`，只记「关掉的」会话），刷新后保留。
- **与设置页开的关系**：设置页「网络搜索」`zhWebSearch` / 「免 Key 网页读取」
  `zhWebFetch` 是**全局能力开关**；本按钮是**会话级临时下线**。两者是「与」关系：
  全局关掉后再打开按钮也不会恢复能力（全局本就未提供）。
- **与第三方搜索壳的关系**：智谱等插件在会话作用域注册的同名工具属于该作用域
  **自身**的注册，不受本按钮的 `restrict` 约束（不越权覆盖他人注册）；本插件自己的
  `web_search` 工具壳则在装壳阶段就按会话状态跳过。
- **主机侧是镜像**：会话状态的权威值在浏览器（localStorage）。`dsh web` 重启后主机
  镜像为空、按「默认开启」处理，浏览器挂载时会把缓存态重新同步下来；因此
  **在未打开网页的情况下重启主机，会话会回到开启态**。
- **通信**：`GET/POST /dsh-zh/api/search-toggle`（挂在既有 `/dsh-zh/api` 前缀下）。
  切换失败时界面回滚到原状态并在按钮旁显示内联错误，绝不出现「界面说关、实际仍注入」。

## 网络搜索

由「网络搜索」开关（`zhWebSearch`，`settings.yaml` 命名空间 `dsh-zh`，**默认开**，
实时生效）控制。开启后本插件为 DSH 提供对话中的网络搜索能力，包含两个层面，
均不引入任何第三方运行时依赖（只用 Node 内置 https，TLS 层调成 Chrome 浏览器
指纹风格）：

**1. 搜索后端接管（web seam provider）**：向官方 web 服务注册组合 provider
`dsh-zh-web`，并把官方 web 实例的后端选择切到它；关闭开关或卸载插件时恢复接管前
的原值（原值可能是官方 `deepseek-search-api`、`deepseek-official`，也可能是智谱
`zhipu-web-search-prime`，按安装环境如实恢复，非硬编码）。

**选路写入通道（宿主代际相关，勿退回旧写法）**：DSH 0.2.1（commit `fda98dadd2`）
起 `WebRuntime` 已**移除** `searchProviderId` 实例字段，改为 `config.searchProvider`
这个 volatile 引用。旧写法 `web.searchProviderId = 'dsh-zh-web'` 只是往实例上挂一个
没人读的普通属性，接管会**静默失效**。当前实现**先写运行态、再持久化**：

1. 运行态通道：旧宿主（≤ 0.2.0）的实例字段 `web.searchProviderId`，或 DSH ≥ 0.2.1
   的 volatile 引用 `cosmokit.volatile.write`。这条通道不经过 Loader，**在 HMR
   事务内也安全**，所以热重载/运行中安装后立即生效；
2. 持久化通道：官方 `ctx.settings.update('web', { searchProvider })`。它内部会走
   `configEditor.edit → hmr.runExclusive`；运行中安装/热重载的 apply 本身就在
   HMR 事务里，嵌套调用必被拒（`HMR transactions cannot be nested`）。因此它只负责
   把选择写进 profile patch：失败时运行态仍然生效，不把整次接管记为失败，
   下次 apply（冷启动）会再尝试落盘。

清空覆盖时不能用 `update('web', { searchProvider: undefined })`：官方 settings 的
`cloneJsonShaped` 会跳过值为 `undefined` 的键（稀疏补丁语义），写入等于没写；必须走
`settings.mutate('web', [{ op: 'unset', path: ['searchProvider'] }])`。卸载恢复同样
先恢复运行态，再尝试持久化——否则在 HMR 事务内卸载会残留指向已注销 provider 的
`dsh-zh-web`，所有搜索报 `configured provider ... not registered`。

接管前的原值存在 `globalThis` 品牌符号里（跨热重载实例共享），恢复 disposer 通过
`ctx.effect` 挂到插件 fiber 上。2026-10-23 实测过两个坑：模块级 WeakMap 会随热重载
丢记录，新实例把 `dsh-zh-web` 自己当成原值；只把 disposer 作为 `installWebSearchProvider`
的返回值、不注册 `ctx.effect`，卸载时 web seam 会注销 provider，但选路仍停在
`dsh-zh-web`。原值未知时（跨进程接管过、持久化值也已是本插件）恢复为第一个可用的
非本插件 provider（优先 `deepseek-official`；fetch 优先 `http`），绝不留下已注销的 id。

组合 provider 每次搜索按**「搜索后端优先级」列表**（`zhSearchOrder`）从上到下挑选
后端：

- 列表里每项是一个 provider id；本插件内置的免 Key 多引擎用占位 id `dsh-zh-free`；
- 某后端**未注册**（`providers.has(id) === false`）→ 静默跳过，不算失败；
- 某后端 `available() === false` → 跳过，不发无用请求；
- 调用**失败** → 记降级运行态（`/dsh-zh/api/diagnostics` 可查），继续下一个；
- 调用**成功但结果整批缺简介**（覆盖率 < 50%，见下方 `SNIPPET_COVERAGE_MIN`）
  → 记为回落候选，继续尝试后面的后端；
- 用户主动中止（AbortError）→ **立刻上抛，绝不换后端重试**；
- 全部后端都失败/无摘要 → 有回落候选就给候选，否则抛最后一个错误；
- **列表为空** = 不接管后端选择（与关闭 `zhWebSearch` 等价）。

设置页「网络搜索」卡片用 ▲/▼ 上下移动调整顺序，改动写入 `zhSearchOrder` 后
立即重新接管、无需重启。默认顺序：`deepseek-search-api` → `zhipu-web-search-prime`
→ `dsh-zh-free`。DeepSeek Search API 计费后把第一项移到末位即可。

> 客户端拿不到 provider 注册表（主机私有字段），因此列表里**不显示**「是否已安装」
> 徽标——标错比不标更误导；真实可用性由主机在执行时判定并自动降级。

原级联语义（智谱优先、失败转多引擎、缺简介重取）现在由**默认优先级顺序**表达，
不再是硬编码：

- **智谱失败自动转多引擎后端**：智谱搜索失败——含敏感内容过滤
  （`ZHIPU_CONTENT_FILTERED`）与网络/凭据失败——对同一查询自动转下一个后端重试；
  用户主动中止（AbortError）不降级、直接上抛；
- **智谱结果缺简介 → 转下一个后端重取**：智谱搜索**成功**但结果的简介覆盖率低于
  50%（`SNIPPET_COVERAGE_MIN`）时，视为该后端降级并继续重取同一查询——
  典型场景是**智谱插件被禁用**：其 provider 仍 `available()`（回退内置 DeepSeek
  搜索），而 DeepSeek 的 `web_search_result` 项只有 `title`/`url`/
  `encrypted_content`/`page_age`（正文加密、本地不可解），`text` 块也不带
  `citations`，因此整批结果零简介（2026-10-16 实测 10/10 条缺失），用户只看到
  标题与链接、无法判断每条讲什么。后续后端失败或返回空结果时**回落该候选**
  （宁可给回无简介结果，也不给空结果或报错），因此该闸门绝不比不加闸门更差；
  返回**空结果**属合法「无结果」，不触发该闸门。覆盖率阈值取 0.5 而非 1：
  正常后端偶有 1–2 条无摘要（如 Wikipedia opensearch 条目）不该整批换后端；
- **Key 型引擎层（可选，Tavily）**：凭据里配了 `TAVILY_API_KEY` 时优先走 Tavily
  官方 API（`Authorization: Bearer`，`search_depth: basic` = 1 点额度；结果取正文
  片段并截到 500 字符），命中即返回、不再触免 Key 引擎。未配置时**静默跳过**
  （不记失败，避免「没填 key」被报成搜索故障）；额度耗尽/限流（HTTP 429/432）
  记 1 小时退避并降级到免 Key 引擎，搜索不会因此整体失败；
- **设置页入口**：多引擎开关与 Key 同在「网络搜索」收缩卡片里（开关原为平铺行，
  已移入卡内）。卡内可填 Tavily API Key，经 `GET|POST /dsh-zh/api/search-credential`
  写入 `$DSH_HOME/.credentials.yaml` 的 `refs.TAVILY_API_KEY`；凭据每次调用现查，
  **保存即生效、无需重启**。界面只显示脱敏提示（前 8 + … + 后 4），明文不落
  localStorage、不进日志；环境变量提供的 Key 优先于凭据文件，此时「清除」按钮禁用
  （改不了已运行进程的环境变量）；
- **免 Key 多引擎级联（学习 Hermes 的 ddgs 元搜索架构）**：DuckDuckGo html
  端点 POST → lite 端点（主引擎，全进程排队串行）→ Yandex + Bing + Wikipedia
  opensearch API（并发兜底、聚合去重；合并顺序即优先级）。传输层以 Chrome 风格的
  cipher/sigalgs/ecdhCurve 发起请求；确认限流后记入 60 秒限流记忆（窗口内跳过 DDG
  直接兜底）。
  **DDG 的 HTTP 202 反爬是 IP + 请求量限流，不是 TLS 指纹问题**（2026-09-23 受控
  复测：primp 随机浏览器指纹、primp chrome、Node 默认 Agent、本 Chrome Agent 四者
  同一时段同样 202；短时间 1–2 次请求后整段 202），因此 DDG 只作「尽力而为」的
  主引擎，真正扛住可用性的是 Yandex/Bing。Hermes/ddgs 同样拿 202，只是它把非 200
  当「无结果」静默丢弃并聚合其它引擎，所以用户看不到该错误。
- **Yandex（无 Key）**：必须用**旧端点** `/search/site/?text=&web=1&searchid=<随机数>`
  （即 ddgs `engines/yandex.py` 用的那个）——`/search/?text=` 已被 captcha 墙接管
  （正文 title=Verification），而 `/search/site/` 仍返回真 SERP（2026-09-23 实测
  12 次请求 0 captcha、每页 10–14 条、中英文结果均沾边）。结果链接是**真实 URL**
  （跳转只藏在 `onmousedown` 的 clck/jsredir 里），不需要 Bing 那样的 ck/a 解包；
  正文出现 captcha 标记时按**失败**归因而不是「无结果」，否则会把拦截误报成
  「查不到」。命中词用 `<b>` **逐字**包住中文（`<b>深</b><b>圳</b>`），所以剥标签
  必须用空串——换成空格会把「深圳」拆成「深 圳」，被 CJK 二元组闸门整批误杀。
- **Bing 双主机 × 双通道**：主机 `cn.bing.com` 优先、`www.bing.com` 次选（2026-09-23
  实测本机 IP 上 www 会对中文查询返回 10 条与查询完全无关的「投毒」结果、每次还
  不一样，cn 同一查询稳定沾边）；每台主机先走 RSS 结构化通道（`&format=rss`，
  体积约 4KB、link 为真实 URL），再走 HTML 结果页。HTML 通道的结果链接全部包进
  `bing.com/ck/a` 跳转（2026-09 改版），解析时解包还原真实 URL 并过滤广告。
- **相关性闸门**：Bing 的某通道返回结果整批与查询词元（拉丁词 + CJK 二元组）
  零重叠时视为投毒响应，丢弃该批结果并换通道；全通道都投毒时按「Bing 无结果」
  处理。Yandex 同样过闸门（整批零重叠时按「无结果」处理）。两者都不把无关链接
  当搜索结果交给模型。
- **失败归因聚合**：所有引擎都拿不到结果时，错误消息逐个列出各引擎的归因
  （`DuckDuckGo 触发反爬限流 (HTTP 202)；Yandex 无结果；Bing 无结果；Wikipedia 无结果`），
  不再只报最后一个错误——否则会把 DDG 的限流误报成全局故障。
- 免 Key 引擎零配置；Tavily 可选，只需在凭据里填 `TAVILY_API_KEY`（见「凭据与隐私」）。

**2. agent 作用域 `web_search` 工具壳**：Web profile 的官方 `dsh-tool-web` 行被
禁用、agent preset 默认不暴露 web_search 时，仅切后端模型看不到工具。本插件在
每个**非极简** Agent 的自身作用域注册同名 `web_search` 工具（参数为 1–4 条
`queries` 数组并合并去重结果）与 `tool:web_search` 指引 section。该 section 是
对官方 `dsh-tool-web` 同名段的**替换**，`order` 沿用官方 `TOOL_WEB_SEARCH`
（2000，运行时经 `systemPrompt.getSectionOrder` 读取），因此中文化不会改变系统
提示词里的位置；
结果渲染官方 `card:'web'`/`kind:'search'` 搜索卡片，单次调用超时 45 秒；工具的
execute 走官方 web seam，因此自动获得上述后端级联与智谱联动。壳的描述与指引
文本随「提示词注入」开关（`zhPrompt`）选择中英文，实时切换。

### 每查询返回条数与分组合并（`zhSearchPerQuery`）

官方 `@deepseek-ai/dsh-tool-web` 把合并上限硬编码为 `WEB_SEARCH_MAX_RESULTS = 8`
（上游 master 仍是 8），且多查询按 **rank 轮询交错**（q1·r1, q2·r1, q1·r2…）。
设置页「网页搜索」里的「每次搜索结果数」是 `web-deepseek-api.count`，只决定
**单查询向 API 要几条**，管不到这道合并上限。

因此本插件提供 `zhSearchPerQuery`（**默认 0**，范围 0–50，实时生效）：

| 值 | 行为 |
| --- | --- |
| `0` | **不接管**：保持官方 8 条 + 轮询合并，与升级前完全一致（零回归） |
| `N` | 装壳并按查询**分组**：查询一 N 条 → 查询二 N 条，跨查询仅做 URL 去重 |

- 该开关**独立于** `zhWebSearch`：即使后端不接管（`zhWebSearch=false`），只要
  `zhSearchPerQuery > 0` 仍会装壳，因为「后端由谁提供」与「结果怎么裁剪/合并」
  是两件事；
- 为此壳的**让位规则**放宽了一条：继承视图里 `web_search` 被**官方定义**占用时，
  只有 `zhSearchPerQuery > 0` 才建立作用域阴影接管它；为 0 时维持原有让位
  （官方壳照常工作）。智谱壳与未知第三方定义仍然一律让位；
- 模型可见文本改为按查询分节：`Sources for "<查询原文>":` + 该查询的来源列表；
  单查询仍是一段式 `Sources:`；
- 右侧 `web` 结果卡片由官方 UI 组件按扁平 `sources` 数组渲染，**不支持分节**；
  卡片仍按分组顺序平铺（前 N 条属查询一，其后属查询二）；
- **实际条数还受 `web-deepseek-api.count` 限制**：provider 请求时执行
  `count: Math.min(options.count, request.maxResults ?? options.count)`。要让每
  查询拿到 20 条，必须同时把设置页「每次搜索结果数」调到 ≥20；只改一个会以为没生效；
- 智谱 `web_search_prime` 单查询硬上限 10 条（上游无条数参数），若把它排在前面
  且只它成功，则每查询最多 10 条。

**职责让位（与智谱插件的关系）**——智谱壳优先、zh_pro 补缺，零侵入不改智谱代码：

- 智谱插件包行存在于 Loader（挂载中或已挂载）→ 智谱壳是 `web_search` 工具壳的
  唯一 owner，本插件不注册壳、撤下已注册的壳，只保留后端接管（智谱壳的 execute
  同样走 web seam，联动对智谱壳同样生效）；
- Agent 继承视图里 `web_search` 已被占用：官方定义（含官方特征片段）→
  **`zhSearchPerQuery > 0` 时接管，否则让位**；智谱定义 → 让位；其它未知第三方
  定义 → 保守让位，绝不覆盖他人注册；本插件自己的壳 → 幂等跳过；
- 极简模式（minimal 预设）是双工具组合承诺，壳与智谱壳同样不注入其中；
- 智谱单独安装 → 智谱壳工作；zh_pro 单独安装 → 本插件补壳；两插件共存 →
  智谱壳工作、zh_pro 只做后端接管。职责切换在智谱热挂载/移除（profile manifest
  监听）、开关或语言变化（settings watch）、web 服务就绪与 agent 生命周期事件
  （`agent/created` / `agent/disposed` / `agent-preset/selected`）时收敛。

**已知限制**：

- 智谱在设置中翻转自身搜索开关后，已存活 Agent 的壳职责要等到下一次收敛时机
  （新会话、切换 preset、开关/语言变化或智谱热装卸）才重新评估；期间模型看到的
  壳可能有短暂滞后，功能不受影响（两种壳的 execute 都走 web seam，后端级联一致）。
- zh_pro 先于智谱热挂载进长跑进程的窗口内，智谱壳首次注册会与本插件已注册的壳
  撞名，智谱以错误级日志报告「注册冲突重试耗尽」后自愈（下次 agent 事件时本
  插件让位、智谱壳正常落位）；冷启动（两插件都在 profile bundles）无此窗口。
- DDG 反爬限流是常态而非偶发（本机 IP 上短时间 1–2 次请求后即整段 202，改客户端
  TLS 指纹无效）；触发后 60 秒限流记忆窗口内自动跳过 DDG，Yandex/Bing/Wikipedia
  兜底照常出结果，用户只在三者同时无结果时才会看到聚合后的错误。
  免 Key 引擎都是公开端点解析，结果质量与条数不及 API 类后端（每条查询向上游取
  约 10 条，4 条查询合并去重后最多 40 条来源）。
- **Tavily 额度消耗**：Key 型引擎层排在免 Key 引擎之前，因此配了 `TAVILY_API_KEY`
  后**每次搜索都会消耗 1 点额度**（免费 1000 次/月，basic 深度），命中即返回；
  用尽后自动降级到免 Key 引擎。若想只在免 Key 引擎全部失败时才动用 Tavily
  （省额度换质量），需要调整 `web-search.ts` 中 `freeSearch` 的层序。
- Yandex 的结果来自其自有索引、不经国内审核，因此同一中文查询在 Yandex 与
  cn.bing.com 上可能得到不同（含更敏感）的结果集；这是引擎属性而非插件行为。
- **「缺简介换后端」的代价**：智谱结果整批无简介时，同一查询会被重取一次（多一次
  网络往返，不额外消耗智谱额度），因此搜索耗时比命中即返回的场景略长；命中免费
  后端缓存或 Yandex/Bing 快速响应时通常无感。诊断快照的
  `webSearchSnippetFallback.count` 可查该闸门在本进程内触发过几次。
  该闸门只覆盖「整批/过半缺简介」；智谱偶尔只给出少量简介时按覆盖率正常放行。

## 网页读取

由「免 Key 网页读取」开关（`zhWebFetch`，`settings.yaml` 命名空间 `dsh-zh`，**默认开**，
实时生效）控制。开启后本插件为官方 `web_fetch`（网页读取）工具提供后端接管，结构与
「网络搜索」章完全同构，包含两个层面：

**1. 读取后端接管（web fetch seam provider）**：向官方 web 服务注册组合 provider
`dsh-zh-web-fetch`，并把 `web` 行的 `fetchProvider` 切到它（经官方 settings 通道持久化；
关闭开关、空优先级列表或卸载时按接管前的值还原，与搜索的 `searchProvider` 接管同款
三通道写入）。每次抓取按**「读取后端优先级」列表**（`zhFetchOrder`）从上到下挑选后端：

- 默认顺序：`deepseek-fetch-api`（DeepSeek 云端读取）→ `zhipu-web-reader`（智谱
  webReader）→ `dsh-zh-free-fetch`（本插件内置免 Key 环）→ `http`（官方本地受限抓取，
  最终兜底）；
- 未注册（如智谱三件套未安装）或 `available()` 为假（如 DeepSeek 未配 Key）的后端
  直接跳过；调用失败记入降级诊断（`webFetchFallback`）后继续下一个；用户中止
  （AbortError）不降级、直接上抛；
- 设置页「网络搜索」卡片内用 ▲/▼ 调整顺序，改动写入 `zhFetchOrder` 后立即重新接管。

**2. 内置免 Key 环（占位 id `dsh-zh-free-fetch`）**：参考 Hermes agent 的 keyless
提取环（`plugins/web/keyless_mcp.py`）实现，按固定顺序依次尝试三家免 Key 公共端点：

- **Exa**（`mcp.exa.ai/mcp`，`web_fetch_exa` 工具）：SSE 响应，返回 markdown 正文；
  从 `# `/`Title:` 行提取标题；
- **Parallel**（`search.parallel.ai/mcp`，`web_fetch` 工具）：JSON 响应；
  `full_content` 缺失时拼接 `excerpts`（实测为摘录级内容）；
- **Keenable**（`api.keenable.ai/v1/fetch/public`）：GET + `X-Keenable-Title` 应用 id，
  返回干净的 `{url,title,content}` JSON；
- 单端点超时 30 秒；触发限流的端点记 60 秒记忆窗口，窗口内直接跳过；
- **Firecrawl 未纳入**：2026-10-19 实测其匿名抓取（`/v2/scrape` 不带 Authorization）
  对本机 IP 返回 HTTP 403（IP 信誉门槛）；
- 与 Hermes 的差异：Hermes 按 per-process 随机光标做 round-robin 起始（多实例分散
  负载），本插件单用户场景固定 Exa → Parallel → Keenable 顺序，行为更可预测。

**安全与数据边界**：

- URL 闸门：仅公开 http(s)；拒绝 URL 内嵌凭据（`user:pass@`）与本机/私网地址字面量
  （localhost、127/8、10/8、172.16/12、192.168/16、169.254/16、`::1`、ULA、链路本地）；
  **未做完整 DNS rebinding 防护**（域名解析到私网 IP 的场景不拦，与智谱插件的
  http-fallback 同一残余边界，如实文档化）；
- 隐私：抓取会把 URL 发给所选后端——免 Key 环的三家都是公共云服务（云端抓取、
  本机不直连目标），敏感 URL 应在设置里把免 Key 环移到末位或关闭本开关；
- 正文前后包「外部网页内容（不可信）」边界标记；正文本地截断上限 200,000 字符
  （超限置 `truncated`）；本插件不存储 URL 与正文，不落盘；
- 不注册任何模型工具（红线同网络搜索）；诊断快照新增 `webFetchSelection` 与
  `webFetchFallback` 字段。

**已知限制**：

- 免 Key 端点都是尽力而为的公共服务：Parallel 免费层常只给摘录级内容（`full_content`
  为 null）；Exa/Keenable 对部分站点可能返回空正文（视为该端点失败，换下一家）；
- 免 Key 环优先级固定，多端点同时限流时全部跳过后按列表继续（本地 `http` 兜底仍在）；
- `http` 兜底是官方 `web-fetch-http` provider：旧版 DSH 的 Web 组合若未挂该行，
  该项自动跳过（未注册 → 静默降级语义）。

## 提示词注入

提示词从设置变更后的后续模型请求开始生效，目标二选一：

- `system`：用官方 `systemPrompt.section()` 注册一个**真实段** `dsh-zh:language`，文本
  写进最终 system prompt，不产生可见上下文消息。必须在官方注册表里做：模型请求的
  system/message 由 `assemble()` 内部生成的 `systemUpdates()` 快照决定，装配返回后再改
  sections 不会进入请求（DSH 0.2.3 起的契约；0.11.4 之前「瀑布里 splice」的写法同样
  无效，因为瀑布内的临时段不产生注册与退役语义）。
  落点由「排序位置」（`zhPromptOrder`，-9999–9999，默认 **100**）决定，与 DSH 官方
  `SECTION_ORDERS` 同一坐标系（数值越小越靠前）：实际注册的 order 是「排序位置 + 0.5」，
  因此稳定落在该档位之后、下一档之前。默认 `100` 落在 `deployment:persona-prefix`
  （order 0，即「你是一个由 … 模型驱动的编码代理。」）之后、官方政策与工具说明区之前；
  改成 `-1001` 及更小则越过 `harness:identity`（order -1000，即「你是由 DeepSeek
  Harness 驱动的 AI 代理。」）排到整段 system prompt 的**最前面**；`-1`～`-1000` 落在
  identity 与 persona 之间（等于某段 order 时按「之后」处理）。设置页只在 `system`
  目标下显示该输入框；输入在失焦或回车时提交，非整数回弹为当前值，超出范围的数字钳到
  -9999 或 9999。
  **撤回语义（0.11.4 起）**：关闭开关、清空文本或切到 `user` 目标时注册被释放，下一个
  模型步骤起该段不再出现在 system prompt 中，官方随即提交一条退役通知（此后不再重复）；
  注入过的文本因此不会像 0.11.3 那样留在会话里直到压缩。若只看得到设置保存、等不到
  `loader/volatile-update`，最迟在**下一步装配**时收敛。
  `{{…}}` 占位符：除 `{{model}}` 外的任何 `{{name}}` 都会把整段降级为原样不插值
  （保守策略，避免未注册变量让请求在准入前抛错）。
  `complete: true` persona（如 minimal preset）在装配后恢复为唯一段并丢弃本段，这种组合
  请改用 `user` 目标。
- `user`：不修改 system sections，在 `agent/pre-step` 插入一条来源为
  `deepseek-harness-zh_pro`、form 为 `notice` 的 `user/message`；聊天记录可展开查看全文。
  该消息的 `source.kind` 为 `plugin:deepseek-harness-zh_pro`（DSH 0.1.7 起会话格式 v4
  要求 source.kind 为生产者自有标识并拒绝 `plugin`；写入与识别同时兼容旧会话已落盘的
  `kind:'plugin'` 形态）。聊天记录的上下文行标签取自 `source.kind`，因此该行显示为
  `plugin:deepseek-harness-zh_pro`（DSH 0.1.7 之前落盘的历史消息仍显示 `plugin`）。
  **去重语义（0.11.7 修复 issue #18）**：同一文本的注入消息只要仍在会话的模型可见表面
  （`session.surface.nodes`）中就不再插入——包括同一回合内工具调用后的续步与之后的每个
  用户回合，整段会话只出现一条。历史事件按 DSH 版本读取：旧版 `session.events`，当前版
  `session.snapshotEvents()`（DSH 0.3.0 起 Session 不再暴露 `events`），再回退私有 `log`；
  修改注入文本或会话压缩把旧消息移出可见表面后会再注入一条。`system` 目标下不产生可见
  上下文消息，不涉及此去重。

旧值 `context` 读取时归一化为 `user`。文本框本地即时回显，静默 600ms 后写入 settings，
失焦时立即写入。开关关闭或文本为空时两条通道都不注入。

**`{{…}}` 占位符防护（`system` 目标，DSH 0.2.1 起）**：`system` 目标的文本会作为 section
进入最终 system prompt，而 DSH 的 `renderPrompt` 对**未注册**或**值 undefined** 的
`{{变量}}` 引用是抛错、不是跳过——用户若在文本框里写 `{{cwd}}`（0.2.1 已移除该内置变量），
整个模型请求会在准入前失败，且报错点远离用户输入、很难排查。本插件检测到文本里含有当前
请求解析不了的占位符时，把该 section 标记为 `interpolate: false`（官方为此场景提供的开关），
文本**原样保留**、不做插值，请求照常发送。可解析的占位符（如 `{{model}}`）维持默认插值语义。
`user` 目标不受影响（那条是普通会话消息，不走提示词插值）。

## 自动展开最新思考

- 流式思考出现时展开最新一条。
- 新思考出现时，只收起上一条由插件自动展开的内容。
- 流式结束后保留最后一条展开，历史会话不自动展开。
- DSH v0.1.2 起会话流默认以「紧凑」视图在每个已完成回答前折叠过程内容（含思考块），该折叠在轮次级生效且高于本插件的块级展开：自动展开在流式期间照常工作；回答完成后，最新思考随官方过程折叠一起隐藏，展开该轮折叠即可查看（插件展开状态保留）。把「对话显示」设为「标准」可恢复由本插件独自控制展开的旧行为。
- 关闭开关或卸载插件时恢复手动状态。

## 默认展开行数与展开模式

- 思考块展开后，正文超过 `thinkMaxLines`（默认 20）行时折叠为 N 行，显示方向由「折叠显示方向」决定：
  「最新 N 行」（默认）显示结尾、「最早 N 行」显示开头。
- 折叠用 **CSS 裁剪**（max-height + overflow + 滚动对齐），不改写正文文本：React 流式更新照常写入 DOM，
  折叠时可见行数随内容增长保持最新 N 行。
- 「展开模式」决定折叠后如何查看剩余内容：
  - **按钮模式**（默认）：折叠正文旁显示独占一行的「展开」按钮，位置随方向：最新 N 行时在正文上方
    （被折叠的更早内容在上方，向上追溯）、最早 N 行时在正文下方（向下展开后续行）；流式输出期间
    「最早 N 行」方向显示一行实时滚动的最新内容（正文固定在开头、看不到新输出），「最新 N 行」方向
    正文已跟随最新内容、不再显示。每次点击再多显示 N 行，直到全部展开后按钮消失；按钮文案带剩余
    行数提示，如「再展开 20 行（还有 60 行）」，剩余不足一批时变「展开全部（还有 N 行）」。展开后
    固定保持全文，后续会话继续、甚至用原版按钮反复折叠/展开都不会再重新折叠；插件不提供「收起」控件，
    收起交给思考块原版按钮。
  - **滚动模式**：正文限定为设置行数的高度并自带滚动条，用鼠标滚轮上下查看全文；没有「再展开」按钮
    与实时行。「折叠显示方向」决定初始位置：最新 N 行初始在底部、流式输出期间默认跟随底部（始终显示
    最新内容），用户向上滚动后暂停跟随、滚回底部恢复；最早 N 行初始在顶部（显示开头），位置完全交给
    用户滚动。
- 按钮模式下用户点过「再展开」后该思考块记住展开进度：即使流式继续增长、或用原版按钮收起再展开
  （正文被重挂），也不会缩回初始 N 行，而是保持已展开的行数（流式增长时仍只显示用户进度对应的最新
  行数）。只有改变「折叠显示方向」才重置进度。
- 流式输出期间点击「再展开」同样立即生效：展开基于正文当前（实时）内容计算，不会因缓存旧文本而回退。
- 折叠只作用于思考块正文，不影响 `自动展开最新思考` 的展开行为。
- `0` 表示不限制行数，此时不起作用。关闭开关或卸载插件时移除折叠样式，正文保持原文。
- 清理折叠样式（关闭开关、正文不足 N 行、点「展开全部」、卸载）只移除本插件写入的
  `max-height/overflow`，**不重置正文滚动位置**：清掉裁剪后浏览器会自行把偏移钳回 0；若正文
  仍被别的插件当作滚动窗，位置由它决定。这样不会与 `dsh-streamfold` 一类逐帧追底的插件
  互相抢写 `scrollTop`（issue #14）。

## 自动归档旧会话

**唯一触发点是点击「新会话」进入空白界面**，并且每天最多清理一次：不做任何定时
检测，也不绑定会话列表的高频变化（普通对话、流式输出、切换会话都不会触发扫描）。
清理时把当天日期写入 localStorage，同一天内再次点「新会话」直接跳过；只有跨天
（第二天）才再清理一次。在设置页修改天数后会清掉当日标记并立即按新阈值清理一次。

评估范围是**全部工作区**的会话：超过 `zhAutoArchiveDays`（默认 7，范围 0–365）
天未活动的会话加入官方归档集合，会话从列表隐藏，日志与工作区归属原地保留。
判定依据是 `session.list` 的 `updatedAt`（创建时间与最近人工消息的较晚者）。
`0` 表示关闭自动归档。

## 自动删除旧归档

与自动归档共用同一个「点「新会话」时每天最多一次」的清理时机，在归档之后执行。
由「自动删除旧归档」设置控制：`zhAutoDeleteDays`（默认 **0 = 关闭**，范围 0–365）。
设为 N 后，**已归档会话中最后活动超过 N 天的直接删除**：

- 走插件「删除会话」同一通道：日志目录整体移入系统回收站、工作区账本席位移除
  （不保留恢复位）；
- 运行中的会话跳过（主机拒绝）；归档集合里没有日志的残留 id 不在会话列表中，
  天然不参与删除；
- 删除会刷新会话与工作区列表，行随即消失；提示条与归档合并成一条
  （如「有 N 个会话已归档；已删除 M 个旧归档会话（日志已移入系统回收站）」）。

以下会话不参与自动归档：

- **运行中**（running）与**空白**（blank，官方列表已隐藏且会被新会话重用）的会话；
- **子代理会话**（`origin: subagent`）；
- **置顶会话**与**当前正在查看的会话**（当前会话取自官方导航持久化在
  localStorage 的 `dsh.sessions.current`）；
- **用户手动「取消归档」过的会话**：记入 localStorage
  `deepseek-harness-zh_pro:autoArchiveSkip`，90 天内不再自动归档。否则下一次扫描
  会立刻把它重新归档，表现为「取消归档按钮失效」。

自动归档使用官方 `workspace.archiveSession` 通道，与手动「归档会话」共用同一个
归档集合，不区分来源。幂等：已在归档集合里的会话不再处理。宿主拒绝归档（该
会话还有正在运行的工作）时静默跳过该会话，其余会话照常归档。

归档发生时，页面顶部会短暂显示「有 N 个会话已归档」的提示条（与官方 Toast 同风格，
约 4 秒后自动消失）；本次没有会话满足条件时不显示。

> 2026-11-26 修复：旧实现读 `sessions.list` 快照的 `current` 判断「当前是否处在
> 空白新会话」并据此只归档一个工作区。运行版 DSH（0.2.2-rc.5 / 0.2.3-alpha.2）的
> `SessionListState` 没有 `current` 字段，判定恒为「不是空白会话」直接返回，自动
> 归档从未执行；且即便执行也只覆盖打开新会话时所在的那一个工作区。现在改为全量
> 扫描会话列表快照、跨工作区评估，并把当前会话从 localStorage 读取后排除。

## 查看已归档

由「查看已归档」开关（`archiveViewEnabled`，localStorage，默认开）控制，与「自动归档
旧会话」归入设置页同一功能组（自动归档在上、查看已归档在下）。**关闭时该功能完全不注册**：
不注入样式、不挂 MutationObserver、
不监听文档事件、不注册词典、不注入归档按钮，也不保留任何 DOM 副作用——不是简单隐藏
DOM。运行时翻转开关立即生效：关闭即卸载全部副作用（已注入的按钮、样式、归档行容器、
监听器全部移除），开启即重新注册。

开启时，每个工作区行（显示工作区实际名字的行）的行尾操作区（与官方「三点」和「新建会话」
按钮并列）新增两个图标按钮（中英文界面都显示，文案随界面语言切换）：**「全选」在最前，
「归档」紧随其后**（该工作区是否有可勾选会话由「会话多选」决定）：

- **「全选」按钮**（四宫格图标，位于「归档」按钮之前；「会话多选」关闭时不注入，
  开启时才显示）：点击一次**勾选该工作区当前视图下所有可勾选的会话**（正常列表 =
  该工作区分组下的官方空闲会话行；归档视图打开时 = 该工作区的归档行），再点一次
  **全部取消勾选**（toggle）。可勾选判定与多选一致：行内出现复选框才算可勾选（运行
  中、待交互、完成未读、blank 等行不勾）。按钮在当前视图所有可勾选会话都已选中时
  高亮（提示再点一次是取消）。操作只看当前视图的行，视图外的行不受影响；多选状态
  与官方行/归档行共用同一份。
- 点击**「归档」**按钮进入该工作区的归档视图 = **切换视图**：该工作区分组下的正常会话行被隐藏，
  归档会话行**顶替其位置直接出现在官方会话列表该分组内**（官方搜索/视图切换/
  工作区菜单等交互保持原生），是官方列表流的一部分——随官方列表**整体滚动（无
  独立滚动条）**，展开后整个列表变长；归档行随官方分组的展开/收起一并显示/隐藏。
  只显示属于该工作区的归档会话，按会话**最近活动时间（更新时间）降序**排序——与
  官方会话列表的 recency 语义一致，行尾「N 天前」按此排序不错位；刚活动/刚归档的
  会话排最前，一打开就能看到。默认显示 5 个；超过 5 个时显示「再展开 N 个归档」
  按钮，**渐进展开**：每点一次多显示 5 个（剩余不足 5 个时为剩余数；归档可能很多，
  一次性全展开会卡），全部展开后按钮变「收起」，再点收回 5 个。子代理（subagent）
  会话与 blank（未使用）会话不列入归档视图——官方列表对它们永不可见（子代理仅在
  其父会话目录中展示、blank 仅作为当前选中的临时「新会话」行），恢复后无从展示、
  点击必然表现为「会话消失」；
- 归档行与官方会话行观感一致：选中高亮；**标题与时间用 caption 灰**（对齐官方
  归档行的 `.sessionRow.archived .title/.time`，读作「不活跃」）；行尾有三点按钮
  （与官方会话行同位置：hover 显示、时间列让位），菜单 4 项——重命名（弹输入框，
  走 per-session rename 通道）、分叉会话（fork + 自动递增标题，成功后打开副本）、
  **取消归档**（官方菜单的「归档会话」对归档行反转为取消归档：行从归档列表消失、
  会话回到正常列表）、删除会话（红色危险项，与正常会话行三点菜单的删除项共用
  「会话删除按钮」开关和回收站路由，弹确认框）。「会话多选」开启且多选非空时，
  菜单追加批量项（项集随多选的归档构成变化，见「会话多选」章）；「批量删除」
  同样跟随「会话删除按钮」开关。菜单打开期间行保持高亮；Escape / 点击外部只关
  菜单，不退出归档视图。菜单卡片观感与官方三点菜单一致（同款半透明菜单底色 +
  背景模糊 + elevation 描边投影）；
- 该工作区没有归档会话时显示「暂无归档会话」；
- 点击归档行：静默取消归档并打开该会话（官方规则：归档会话必须先恢复才能打开，
  且归档中的会话不能保持为当前选中——「只打开不恢复」无法实现）。已打开的行
  **原位保留、外观不变**（仍是标题 + 相对时间，无任何标记），可连续点开多个会话
  浏览、列表零扰动；退出归档视图后再次进入，列表只含当前仍归档的会话。已打开的
  行再点一次等于重新打开；想把它放回归档，用正常列表该会话行三点菜单的官方
  「归档会话」；
- 退出方式：再点一次该工作区的归档按钮、按 Escape、点击该工作区「新建会话」按钮
  （会切到新会话界面）。点击页面其他任意区域**不会**退出归档视图，归档行持续显示，
  直到用户主动切回默认列表；
- 「未分组」会话桶同样注入归档按钮（该行没有官方「新建会话」按钮，归档按钮直接
  显示在行尾），点击查看不属于任何工作区的归档会话。

取消归档**优先走官方客户端 API** `workspaces.unarchiveSession`（走官方 RPC 并把
返回的完整归档集合 install 进客户端快照，因此归档集合与界面即时一致，不存在
「写入→follow 流回灌」的滞后窗口），与自动归档/手动「归档会话」共用同一个归档集合，
不区分来源。该 API 缺席（旧版宿主）时回退插件主机路由 `/dsh-zh/api/session.unarchive`：
宿主 workspaceRegistry 公开 unarchive API（DSH 2026-09-12 起）时直接走官方串行链，
归档集合与内存缓存即时同步、无需重启；更旧的宿主回退 storageDomain 直写（2026-09-24
修复 issue #8：`global.set` 是整体替换，直写必须保全量 state——此前只写
archivedSessionIds 单字段会冲掉 schema 必填字段，重启后 workspace 域校验失败、
dsh 无法启动），此路径下进程重启前官方列表可能仍按旧缓存把该会话过滤在归档中
（主机日志一次性提示 `workspace-unarchive-partial`）。

取消归档失败（官方 API 拒绝或路由返回失败）时不隐藏行，而是提示「取消归档失败：
{原因}」，不制造「行消失了、会话却没回来」的假成功。

归档行是注入官方列表流的纯 DOM 容器（不使用 React 槽位），挂在官方分组容器末尾；
官方重渲染瞬间或离开分组视图（如搜索展开）时容器先摘下、工作区行回来后自动挂回，
不退出归档视图。

## 删除会话（回收站）

会话列表行悬停出现的三点菜单中，额外提供「删除会话」项（危险样式，红色，图标与官方
菜单同源的垃圾桶）。点击后
先显示确认框，确认后执行删除。**该菜单项在中文和英文界面都显示**，文案随界面语言
切换（中文「删除会话」/ 英文 Delete session）；由「会话删除按钮」开关控制是否显示。

**官方「显示已归档」视图的归档行同样提供该项**（2026-09-24 修复）：该行菜单的锚点
文案是「取消归档」而不是「归档会话」，此前按归档文案匹配会落空，已归档会话因此拿不到
删除入口——官方明确不做删除（「会话可以归档但绝不会被删除」），这是删除能力的唯一
盲区。现在锚点同时接受「归档会话」与「取消归档」两组文案（中英文各一对）。插件自建
归档视图的行菜单自带取消归档与删除项，会被显式跳过、不重复注入。

**注入项在菜单内容重渲染后自动恢复**（2026-11-13 修复）：菜单里的「在应用中打开」是
子菜单触发器，指针移到它上面时官方会重渲染菜单内容；此前这次重渲染会连带摘掉插件
注入的项且不再补回（表现为「鼠标移到子菜单项上，删除/批量项消失」）。现在菜单内容
重建后会自动补注入，注入项随菜单稳定存在。

删除语义（与官方「归档会话」不同）：

- 日志移入系统回收站：会话日志目录（`~/.dsh/sessions/<项目>/<会话 id>/`）整体移入
  Windows 回收站 / macOS 废纸篓 / Linux XDG Trash，可从系统回收站手工还原文件；
- 不保留恢复位：同时调用官方 `Workspace.detachSession` 从工作区账本移除该会话槽位，
    因此删除后会话不再出现在会话列表、搜索或正常的归档视图结果中；即使从系统回收站还原目录，
  也只会被当作孤儿数据，不会自动恢复为会话；
- 运行中的会话拒绝删除（提示先停止或等待结束）——避免边写日志边移动文件；
  已打开但空闲（idle）的会话允许删除，包括当前正在查看的会话——删除前
  自动取消待处理消息并等待收敛（日志写盘完全由 `session/event` 驱动，
  空闲会话不会落盘，移走文件后不会「删除后复活」）；删除当前查看的会话
  成功后，客户端自动跳转到新会话页面；
- 驻留内存（live）的会话无法从 registry 卸载（上游没有按 id 卸载 live
  agent/session 的公开 API）。删除这类会话时自动把它加入官方归档集合
  （archivedSessionIds，官方语义：在所有分组不可见），保证删除后从列表
  消失；从回收站恢复时会自动取消归档并重新挂载工作区，会话重新可见。
  **从未驻留内存（冷）的会话删除后不触碰归档集合**：日志移走后官方列表
  的持久化数据源不再包含它，行自然消失——删除与「归档」是两个独立语义，
  删除入口绝不借用归档来假装删除。
  会话已从工作区账本与列表移除后，正常用户流程不会再次访问它。**已删除
  的会话不会出现在归档视图里**：归档视图按主机维护的「已删除集合」
  （`/dsh-zh/api/session.deleted`，删除成功全量回传、恢复成功移除，并与
  回收站清单取并集）把归档集合中的已删除项排除——否则上述「加入归档
  集合隐藏」的驻留会话会在归档视图里复活（2026-09 批量删除回归）。进程
  重启后已删除集合清空，但被删会话的摘要也随之消失，归档视图同样不再
  显示它们；归档集合（archivedSessionIds）中的死 id 会残留但无界面影响。
- **官方列表与搜索里的已删除会话行同样隐藏**（2026-09-25 修复）：官方归档
  集合只作用于「隐藏已归档」视图——视图切到「全部对话（显示已归档）」或
  「仅显示已归档」时，被删会话会作为灰色归档行重新出现，最典型的是掉进
  「未分组」桶（账本席位已随删除移除，它不再属于任何工作区）；官方内容搜索
  也会把它列出来。本插件按已删除集合给这些官方行打标记并用样式隐藏，行**不
  从 DOM 摘除**（行由 React 托管，外部移除会让下一次 reconcile 找不到节点），
  父级容器随之塌陷为 0 高、列表不留空位；某个分组若只剩被删会话则整个收起
  （官方「仅显示已归档」视图不会替我们丢掉空分组）。已删除集合为空时不打
  任何标记、不注入任何样式——没删过会话的界面与官方完全一致。从回收站恢复
  会话后集合同步移除该 id，标记与样式一并撤销、界面立即复原。

实现方式：客户端三点菜单注入 + 主机 `/dsh-zh/api` 路由（`auth: 'required'` +
`owner` Peer 准入 + 同源/CSRF 信任围栏：拒绝 `cross-site`/`same-site` 与跨源 `Origin`，
POST 要求 `application/json`；Host 白名单与认证由宿主 `connection`/`webServer` 承担，兼容 `--host` 局域网与 `--trusted-host` 反代部署）。删除
成功后客户端刷新会话与工作区列表，行立即消失。被删除会话的清单保存在进程内存中
（进程重启后清单清空，属预期；回收站内容仍由操作系统管理）。已删除集合在
每次进程内首次查询时与官方归档集合对账自愈：归档 id 的日志无法读取
（`stat` 快照无结果或对应目录缺失）即判为已删除——活归档会话的日志必然在磁盘——
因此热更丢失内存态或历史残留的死 id 都能被重新识别，无需用户操作。

物理定位按 DSH 版本演进兼容（2026-09-07 起）：DSH 0.1.2-rc.1 用
`sessionPersistence.locate` 拿物理路径；0.1.3-alpha.1 起该公开面句柄化
（`readRaw`/`locate` 不再公开），改用 `stat` 快照的 header + 按
`~/.dsh/sessions/<项目>/<会话 id>/` 目录扫描定位。**定位失败或后端
类型无法移入回收站时，删除直接中止并报错（不改动任何数据）**——绝不
退化为「只移账本、日志留在原地」的假删除（否则会话会残留在官方列表的
「未分组」分组里，2026-09 实测定界）。

回收站清单（进程内）支持「恢复」：Windows 通过 Shell COM 定位回收站条目并移回
原路径（字节级还原）；macOS 从 `~/.Trash` 移回；Linux 按 XDG trashinfo 还原。
恢复后会话重新出现在列表（未分组，除非其工作区记录仍存在）。

已知限制：运行中的会话拒绝删除（提示先停止或等待结束）；日志目录无法定位或后端
类型不支持回收的会话**中止删除并报错**（不改动任何数据，可修复环境后重试）。

## 会话多选

由「会话多选」开关（`batchOpsEnabled`，localStorage，默认开）控制，中文和英文界面
都生效，文案随界面语言切换。

- **复选框**：官方会话行行首有一个状态 slot——运行中、待交互（等待批准/回答/计划
  审阅）、完成未读、子代理运行中的行会显示状态圆点图标，空闲会话的 slot 为空。
  鼠标悬停**空的 slot** 时出现复选框（悬停行首图标位；聚焦时同样显示），勾选后
  常显。有图标的行（运行中、待交互、完成未读）不出现复选框、不能多选；
  新会话占位（blank）行与快照里运行中的行同样不出现；工作区分组头行、搜索结果行
  不匹配会话行结构，天然排除。已勾选的会话若开始运行/被删除/变回占位，自动从
  多选中移除并摘除复选框。**归档视图中的归档行同样出现复选框**（slot 即归档行的
  行首占位，与官方行共用同一 `data-dsh-zh-batch-check` 标记与同一份多选状态）：
  勾选阻止冒泡、不触发行打开（取消归档 + 打开）；运行中的归档行不出现复选框。
- **全选按钮**：工作区行操作区最前（查看归档按钮之前，见「查看已归档」）有一个
  四宫格「全选」按钮（随「会话多选」开关显示/隐藏）。点击一次勾选该工作区**当前
  视图**下所有可勾选的会话（正常列表取官方空闲行、归档视图取归档行），再点一次
  全部取消；该工作区所有可勾选会话都已在多选中时按钮高亮。操作只看当前视图的行，
  多选状态与官方行/归档行同一份。
- **多选**：勾选状态是页面内存态，跨工作区分组生效；点击复选框不会打开会话
  （阻止冒泡）。平铺视图（groupBy flat）的空闲行官方不渲染行首 slot，无图标位
  可悬停，因此不出现复选框（分组视图不受影响）。
- **批量菜单**：多选非空时，点击任意会话行三点按钮，菜单在「归档会话」之后追加
  批量项。**提供哪些项由多选的归档构成决定**（`batchSelectionArchiveKind`）：
  - **全部未归档** → 「批量删除（N）」（危险样式）+「批量归档（N）」；
  - **全部已归档**（官方「显示已归档」视图里勾选）→ 「批量删除（N）」+
    「批量取消归档（N）」（已归档会话再归档无意义，恢复才有意义）；
  - **两类混选** → **只有「批量删除（N）」**：归档与取消归档都只对一半选中项成立，
    对另一半是反向操作，提供任一项都会误导。
  N 为当前多选数，官方菜单项原样保留。注入的批量项图标与官方菜单同源（垃圾桶/
  归档/取消归档，随危险样式变红）。「批量删除」跟随「会话删除按钮」开关：该
  开关关闭时删除入口整体隐藏，多选菜单只保留归档方向那一项。**归档视图的归档行
  菜单**在多选非空时按同一规则追加批量项。多选状态与官方行同一份，跨正常列表/
  归档视图生效——正常列表勾选的会话也能在归档行菜单里被批量删除。
- **批量删除**：先弹确认框（说明日志移入系统回收站、不保留恢复位、运行中的会话
  会被跳过），确认后逐个串行调用主机 `/dsh-zh/api/session.delete`；全部成功提示
  「已删除 N 个会话」，部分失败提示「完成 X 个，失败 Y 个」及首个原因；若删除了
  当前查看的会话，跳转到新会话页面。完成后刷新列表并清空多选。
- **批量归档**：先弹确认框（可随时在归档视图中恢复），确认后逐个调用官方
  `archiveSession`（与手动/自动归档共用同一归档集合，不区分来源），完成后提示
  「已归档 N 个会话」、刷新列表并清空多选；运行中/占位行自动跳过并计入失败数。
- **批量取消归档**：先弹确认框，确认后逐个走**官方 `workspaces.unarchiveSession`**
  （与归档视图的单项/批量取消归档同一通道；旧版宿主缺该 API 时回退主机路由），
  完成后提示「已取消归档 N 个会话」、刷新列表并清空多选。
- 开关关闭时立即移除全部复选框并清空多选；卸载插件同样清理（样式、监听器、
  选择状态全部随 Fiber 释放）。

## 服务监控

设置页「服务监控」是与「对话样式相关」「对话列表相关」并列的独立收缩卡片（复刻官方插件设置卡样式：12px 圆角边框、头部两行标题/描述 + 旋转箭头、展开换背景，默认收起，折叠态记忆在 localStorage）：总开关、刷新间隔与自定义监控项都在卡片内。总开关（`serviceMonitorEnabled`，**默认关**——进程归属与定位目录按平台尽力而为，并非所有环境都可用，需要时显式开启）在中文和英文界面都生效；关闭时注销右栏 tab 类型（引导页无入口、openTab 拒绝），且主机本来就没有后台任务，零开销。开启时主机没有后台定时任务：网页每次拉取快照时对比扫描缓存年龄，超过网页设置的刷新间隔才重新扫描本机 TCP 监听端口（Windows `netstat`、Linux 优先 `ss` 回退 `netstat`、macOS `netstat`），与「基线」（面板开始工作后第一次扫描时已在监听的端口集合）对比；并发拉取共享同一次进行中的扫描：

- 面板以**双形态**呈现，共享同一份轮询快照：① **左侧边栏原位置**（会话列表与底部设置之间）的 DOM 注入面板——无服务时整体隐藏、rail 折叠时隐藏、被官方重挂挤出时自动重插（原行为完整保留）；② **右侧边栏 tab**（官方两阶段协议：阶段一 `sidebarRightTabs` 注册页面类型，阶段二 keyed 槽位 `sidebar.right.pane.tab` 按 id 分发正文）——开启后在右栏引导页（guide）出现「服务监控」入口胶囊（排在官方「文件」之后），空态显示提示不隐藏。tab 芯片标题与面板标题随界面语言切换。对话中启动的本地服务（基线之外新出现的监听端口，如 `127.0.0.1:81`）显示为：绿色圆点 + 地址:端口 + 存活时长（刚刚 / N 分钟 / N 小时 / N 天），按启动时间从新到旧排列。悬停（或键盘聚焦）在线条目时**按需查询**监听进程归属：首次悬停先显示「正在查询监听进程…」，主机解析完成后提示**原位替换**为归属内容——进程名（PID）、可执行文件完整路径、启动命令行；Windows 上 PID 4 的内核 http.sys 端点由主机按 `netsh http show servicestate view=requestq verbose=yes` 的注册 URL 反查挂靠进程，并标注「经 http.sys 内核队列定位」。点击在线且已定位到进程的条目，由主机在文件管理器中定位该进程文件所在目录（Windows `explorer /select`、macOS Finder 显示、Linux xdg-open 所在目录）；未定位到进程的条目不可点击。tab 正文是纯 DOM 面板（React 容器只负责生命周期）：多个会话各自打开时共享同一份轮询快照（服务监控是机器级事实，不是会话级）。
- **条目操作按钮（仅右栏 tab；左栏面板不提供）**：在线条目的存活时长后面有三个操作按钮（悬停或键盘聚焦条目时显示，触屏常显）：**排除监控**（点击即执行，无确认框）——把该端点重新放入基线：条目立即从监控列表消失、端口出现在 tab 底部「基线端口」区（可再点击恢复监控）；自定义监控项条目的「排除监控」= 从设置移除该项并放回基线端口（否则探活会让它复活）。**永久监控**（确认框「是否执行」）——把端口加入设置页「服务监控」的自定义监控项（localStorage），主机侧同时把端点放入基线，自动发现列表不再出现该条目；自定义项永不因基线规则隐藏、始终显示在线/离线状态，达成「永久监控」。同端口项已存在时提示重复。**终止进程**（确认框「是否执行」）——由主机用**普通权限**尝试终止监听进程（Windows `taskkill /F /PID`、macOS/Linux `kill` SIGTERM，均不提权）：确认框显示进程名与 PID，他人或系统进程可能因权限不足失败；未悬停解析过归属的条目先提示「请先悬停解析」；结果以页面顶部 toast 反馈（成功「已发送终止请求」/失败「终止失败」）。终止成功后条目随下一轮扫描自然消失（自动发现）或转为离线（自定义项）。
- 归属查询的缓存语义：查询一次即按监听端点缓存（自定义监控项与自动发现条目一致），再次悬停立即显示；服务停止监听后缓存清除，服务重现后下次悬停重新查询。解析命令失败（如权限不足）30 秒内同端点不重复发起，之后悬停自动重试。轮询、快照与点击路径不产生进程查询——查询只由悬停/聚焦触发，这是该功能唯一的进程枚举开销。
- 面板排序：自动发现条目（绿点 + 地址 + 存活时长，按启动时间从新到旧）排在**最上方**——新监控到的服务一出现即自动置顶；自定义在线条目排其后；离线的自定义条目自动沉底。面板头部显示计数徽标；左栏形态无服务时整体隐藏，右栏 tab 空态显示提示。最多显示 50 条。
- **左栏面板一屏最多 10 行**（2026-09-24 起）：超出部分不撑长侧栏，改为在列表内滚动——**滚轮可用，但不显示滚动条**（三套声明覆盖 Firefox `scrollbar-width`、旧 Edge `-ms-overflow-style`、WebKit/Blink 伪元素；滚动条会挤压行宽、在窄侧栏里很吵）。列表下方出现一个圆形**向下箭头**表示还有更多：点击向下翻一屏（每次约 9 行，留一行做视觉衔接）；滚到最后一行时箭头自动**翻转向上**，点击回到顶部。10 行以内不溢出时箭头不出现、面板高度随条目数自然收缩。该上限**只作用于左栏面板**，右栏 tab 仍撑满容器、不限行数（原行为）。
- **左栏面板标题可点击收起**（2026-12-05 起）：标题整行是按钮（右侧 chevron 指示状态，展开朝下、收起朝右），点击即收起——收起后下方**只显示排序后的最新一条监控**（仍可悬停查询进程、点击定位目录），其余行与「还有更多」箭头一并隐藏，面板高度收紧到一行；再次点击标题展开。收起态持久化在 localStorage 的 `serviceMonitorPanelCollapsed`（默认展开），跨刷新与会话保持；该交互只作用于左栏面板，右栏 tab 不参与收起。
- 服务停止监听后条目消失；同一端口停止后再次监听按新条目记录（时长重新计算）。开关关闭时两形态同时拆卸（左栏面板移除、右栏注销类型；已打开的 tab 由官方按类型消失处理，用户手动关闭）；左栏 rail 折叠时面板隐藏，展开后恢复。
- 监控窗口 = 面板开始工作之后：第一次扫描时已在监听的端口（基线，如 DSH 自己的 3080）不显示；插件热重载后基线重建；页面关闭/不可见期间不扫描，重新打开页面后的第一次拉取（缓存已超龄）重建基线。开关开启期间轮询保持运行（tab 未打开也保持快照新鲜，打开即显示当前状态）。**右栏 tab 底部提供「基线端口」区**：列出基线内的端口（按端口升序，每次显示 10 个，「显示更多」追加一页），点击某个端口即把它移出基线、立即进入监控列表（标记来源为基线恢复，时长从恢复时刻起算）；左栏面板不提供该交互。
- 扫描失败（命令缺失/超时）保留上次数据并只告警一次，面板不闪断。
- 自定义监控项：设置页「服务监控」卡片里添加（添加行在列表上方：名字（可空）+ 地址，地址支持 `127.0.0.1:81` / `localhost:3000` / `[::1]:8080`，回车或点「添加」，新条目追加显示在卡片最下方，卡片高度随内容自适应）。**已添加的条目行内就是文本框**：名字和地址可随时修改，回车或失焦保存；地址无效时该行地址框标红并提示、不保存（保留原值与草稿）；删除按钮紧跟条目。每添加一项即常驻面板：在线绿点（悬停按需查询归属、点击定位进程目录；目标是本机监听时按最近扫描匹配，含通配监听 `0.0.0.0`/`[::]`，`localhost` 归一化，远程域名不归属）、离线灰点（不可点击），永不因基线规则隐藏；有名字只显示名字，无名字才显示地址。
- 刷新间隔：`serviceMonitorIntervalSec`（默认 10 秒，范围 2–300）是**唯一的节奏设置**——网页把它随每次轮询带给主机，作为扫描缓存的允许年龄：距上次扫描超过它才重扫，否则直接返回缓存；修改即时生效（setTimeout 自循环）。自动发现条目的信息延迟 ≤ 一个刷新间隔；页面不可见时浏览器暂停轮询 = 完全零扫描。
- 平台与环境需求（归属/定位为尽力而为）：端口扫描与探活在 Windows / macOS / Linux 都可用——Windows `netstat` 内置，macOS `netstat` 内置，Linux 需 iproute2 的 `ss`（缺失时回退 net-tools 的 `netstat`，两者都没有则面板无数据）。悬停进程归属：Windows 用系统自带 PowerShell（需 PowerShell 3+/Win8+，`Get-CimInstance`），macOS 用系统 `ps`，Linux 读 `/proc`（仅当目标进程与 DSH 运行用户一致、或对 `/proc/<pid>` 有读权限时能取到名称/路径，否则显示「未定位到监听进程」）；PID 4 内核端点的 http.sys 反查（`netsh`）为 Windows 独有。点击定位进程目录：Windows `explorer /select`、macOS Finder 均内置可用，Linux 需桌面环境的 `xdg-open`。自定义监控项仅接受本机回环地址（`localhost` / `127.0.0.0/8` / `[::1]`）：设置页添加或修改地址时，非回环地址会被标红拒绝；历史遗留的非回环条目不发起 TCP 连接、恒显示为离线（探活不对非环回目标发起连接，避免被用作内网/公网扫描器），且不影响其余条目与快照返回。
- 数据流：浏览器按刷新间隔轮询 `POST /dsh-zh/api/service-monitor`（请求体携带自定义监控项与当前 `intervalSec`；主机对比扫描缓存年龄——超过间隔才重扫，否则返回缓存，再逐项探活自定义监控项：仅环回项发起 TCP connect，非环回项直接按离线返回，单项异常不拒绝整个请求；`owner` Peer + 同源/CSRF + `application/json` 信任围栏，Host 白名单与认证由宿主承担，与「删除会话」路由同一策略）；页面不可见时暂停轮询，回到前台下一轮补上。GET 同路径为调试入口（`?intervalSec=` 可选，缺省要求最新）。悬停走 `POST /dsh-zh/api/service-monitor/resolve` 按需解析并缓存归属；点击走 `POST /dsh-zh/api/service-monitor/open`，主机读取已缓存归属后执行平台 reveal 命令；路径永远来自主机进程枚举，不接受请求传入。条目操作走 `POST /dsh-zh/api/service-monitor/rebaseline`（排除监控；`persist:true` 时为「永久监控」主机半步）与 `POST /dsh-zh/api/service-monitor/kill`（普通权限终止，PID 来自已缓存归属，同样不接受请求传入）。不注册模型工具、不上传数据；自定义监控项只存浏览器 localStorage，不落主机磁盘。

## 插件同步

设置页「插件同步」是与上述各卡并列的独立收缩卡片（同一套官方插件卡样式，默认收起；展开状态不持久化，也不占用 localStorage 字段）。它解决的是「同一个 DSH 装了多份 profile（`web` / `desktop` / 自定义），插件却要分别安装」的问题：以**当前 profile 的另一侧**为参考，把其中已安装的插件同步进当前 profile。

- **方向随当前环境自动确定**：在网页端（`web`）运行就是「桌面版 → 网页端」，在桌面版（`desktop`）运行就是「网页端 → 桌面版」。桌面版与 `dsh web` 共用同一套插件机制，两侧互为参照，因此不需要（也不提供）固定方向。其它自定义 profile 先试 `web`、再试 `desktop`；请求参数 `source` 可显式指定参考 profile 覆盖默认方向。
- **一键操作**：展开卡片后点「检查差异」拉取计划，点「一键同步」执行；卡片头部徽标显示待同步条目数。同步中按钮变为「同步中…」并禁用，避免并发操作。
- **同名包只取最高版本**（只增不减，绝不卸载也绝不降级）：
  - 参考有、当前没有 → **待安装**（`install`）；
  - 两边都装了且**参考版本更高** → **待更新**（`upgrade`）；
  - 两边都装了且版本等价，但参考把该包选为 bundle、当前没选 → **待启用**（`enable`）；
  - 两边都装了但**当前版本不低于参考** → 跳过（界面上单独列出「当前 ≥ 参考」，说明为何不在待同步清单里）；
  - 其余归入「已一致」，不产生动作。
  - 版本比较只看版本核心（`^4.0.0` 与 `4.0.0` 视为等价，不因写法差异判更新）；预发布按 semver 规则排序（`1.0.0-beta.2` > `1.0.0-beta.1`）；`link:` / `file:` / `workspace:` / git 等无法按版本号比较的来源不参与比高低，仍按参考记录同步。
- **只读参考**：参考 profile 的 `package.json` 只用于计算差异，全程不被改写；计算计划也不写任何文件。
- **「待更新」是两步操作（先卸载再安装）**：官方 `installBundle` 在有 HMR 时若发现同名依赖已在当前 profile 的 `dependencies` 里，会在 pnpm 启动前直接拒绝（`already-installed`）——它假定调用方已卸载旧版本，官方插件页的更新同样是 remove → install 两步。因此升级条目按「卸载旧版本 → 安装新版本」执行；`install`（全新包名）与 `enable`（只改 bundle 选择）仍是一次调用。
  - **失败即回滚**：本功能承诺只增不减。若卸载成功但新版本没装上（常见原因是 pnpm 11 的 `minimumReleaseAge` 默认 24 小时观察期挡下了新发布，或构建脚本待允许），会按当前 profile 原本记录的值把旧版本装回去，并在该条目上说明「已回滚到 …」；回滚也失败时明确要求手动重装并给出 spec。
  - **卸载失败不回滚也不继续**：旧版本本来还在，该条目直接报告卸载失败的原因（如 `not-removable`、`stop-profile`），本次不改动任何东西。
  - 运行时若没有 `removeBundle`（更老的 DSH），升级条目给出可读说明，而不是抛出 `is not a function`。
- **安装通道**：复用 DSH 官方 `pluginManager` 服务（与桌面应用侧栏「插件」页、`dsh plugin` 同一实现）。因此自动获得它的全部保护：profile 文件锁、peer 兼容检查（不满足时回 `incompatible-version` 并说明缺哪个 peer）、失败时把 `package.json` 与 `pnpm-lock.yaml` 回滚、构建脚本需显式允许。桌面版 Host 的 PATH 不含 node/pnpm，官方实现会改用应用内置的 pnpm（经 `profileContext.packageManager`），这也是本功能不自行调用 pnpm 的原因。
- **逐条结果**：每个条目显示自己的落点——已生效（`applied` / `overridden`）、需重启（`restart-required`，如启用了一个启动期生效的 bundle）、失败（带原因）。全部落地才提示「同步完成」，否则提示「部分未生效」。
  - 官方对预期拒绝只回错误码、不携带 `diagnostic`（`already-installed` 即此类），界面不能因此只显示「失败」而无原因。这类情况按已知错误码补一句中文原因（`already-installed` / `not-removable` / `stop-profile` / `bundle-in-use` / `incompatible-version` 等）；未知码保留通用失败文案并附错误码。
- **构建脚本**：若某包的安装被构建脚本拦下（pnpm 返回 `pendingBuilds`），该条目旁会出现「允许构建脚本并重试」，由用户显式确认后仅对该包重试（对应官方 `approvedBuilds`）。
- **路径**：`GET /dsh-zh/api/plugin-sync` 回差异计划；`POST /dsh-zh/api/plugin-sync` 执行同步（请求体可选 `source` 覆盖参考 profile、`only` 限定单个包名、`approvedBuilds` 允许构建脚本）。与 `/dsh-zh/api` 其余路由共用 `owner` Peer + 同源/CSRF + `application/json` 信任围栏（Host 白名单与认证由宿主承担，不限制主机地址）。
- **安全围栏**：参考 profile 名必须是 `profiles/` 下的单层安全目录名（拒绝 `/`、`\`、`.`、`..`、`node_modules`），且必须已存在；不允许把当前 profile 自身当参考；`pluginManager` 缺席时执行直接失败而非静默成功。
- **不注册模型工具、不上传数据**：本功能只读写本机 profile 文件，不涉及凭据，也不写 localStorage 或 `settings.yaml`。

## 其它插件的热装卸与让位

本插件在后台监听当前 profile 的 `package.json`：裸 `dsh plugin add` / `dsh plugin remove`（以及桌面版插件页、设置页「插件同步」）增删的**其它**插件会在运行中直接挂载/卸载，通常不必重启。

- **让位优先**：DSH 自身也响应 `dsh.profile.bundles` 变化（内置 HMR 行），会把同一个插件挂起来。同一个包出现两份 Loader 条目会让 client-modules 报 `package X resolves from multiple active Loader sources`，并连带 prompt section、工具、HTTP 路由与侧栏 tab 全部「already registered」——右侧栏会退化成显示原始 key、内容区不可用。因此本插件一旦发现自己挂的包同时也被 DSH 加载，会在约 1.5 秒与 4 秒两次复查后**撤销自己那份**，只保留 DSH 的；日志出现「热挂载让位: <包名> 已由 DSH 自身加载」。
- **让位不影响功能**：让位后该插件由 DSH 自己运行，行为与重启后一致，只是不再有第二份。
- **兜底仍在**：DSH 的 HMR 行被关闭或缺失、或组合失败（日志报需要重启）时，本插件仍会把新装插件挂上来——这是「不重启生效」的最后一条通道。
- **跳过已存在的行**：bundle patch 插入的行若已经在 Loader 里（DSH 自己加载的），本插件直接跳过，不再制造第二份；日志「跳过热挂载: <包名>」。
- **卸载只动自己那份**：插件从 profile 移除时，本插件只按自己生成的行 id（`zh-` 前缀）卸载，不会去拆 DSH 自己加载的同名行。
- **关闭插件同样生效**：官方的「关闭」只把包从 `dsh.profile.bundles` 移除、保留依赖声明。若本插件曾热挂载过该插件，关闭时会一并撤掉自己那份（日志「bundle 已关闭: <包名>」），不会出现「界面上已关闭、插件其实还在跑」。

## 数据与信任边界

- 不上传数据。模型工具注册仅限「网络搜索」的 agent 作用域 `web_search` 工具壳
  （经用户明确要求加入，随 `zhWebSearch` 开关装卸，注册面在 Agent own scope，
  卸载可逆）；除该工具壳外不注册任何模型工具。
- 除显式开启的提示词注入、代理角色提示中文化、工具说明中文化与上下文注入中文化外，
    不修改模型请求；前两者只改写发往模型的 system prompt 与工具说明，不写会话历史；
    上下文注入中文化替换 DSH 注入会话历史的官方英文文本（仅注入框架文本，用户消息、
    指令文件正文、skill 描述与第三方插件消息不动），关闭后新注入恢复英文，已写入会话的
    部分按官方行为保留。
  后两者只改写发往模型的 system prompt 与工具说明，不写会话历史。
- 网络搜索开关开启时，搜索查询会被发送到所选后端：智谱插件在场且可用时发往智谱
  （由智谱插件处理其凭据与回退）；配了 `TAVILY_API_KEY` 时发往 Tavily 官方 API
  （密钥只进 `Authorization` 请求头）；否则发往公开的 DuckDuckGo/Yandex/Bing/
  Wikipedia 端点。本插件不存储查询与结果，也不把密钥写入配置、日志或诊断快照；
  设置页「网络搜索」卡片是密钥**唯一**的落盘入口（写 DSH 凭据文件的 `refs` 段），
  界面与接口响应都只经手脱敏提示。
- 本地界面设置只写浏览器 localStorage（含「智能搜索」会话开关，键
  `deepseek-harness-zh_pro:search-toggle`，只记被关掉的会话 id，不含任何内容文本）。
- 提示词设置只经 DSH 官方 settings 服务写入 `settings.yaml`。
- 默认关闭提示词注入，关闭时没有额外 token 消耗。

## 主题与外观

本插件自建的界面元素（确认框、菜单卡片、设置页卡片与输入框、开关、提示条、归档视图）
不固定颜色，全部引用 DSH 主题令牌，因此**随 DSH 的浅色/深色主题自动切换**，无需单独设置。
自建元素与官方同名组件使用同一组令牌，外观与官方保持一致（弹窗用 `--dsw-alias-bg-layer-2`
+ `--dsw-elevation-prominent`，输入框用 `--dsw-alias-bg-layer-3`，开关用
`--dsw-alias-brand-primary` 轨道 + `--dsw-alias-label-primary-foreground` 旋钮）。

已知的低对比（沿用 DSH 官方调色板既有取值，非本插件引入）：次要说明文字
（`--dsw-alias-label-tertiary`）与归档行的 caption 灰（`--dsw-alias-label-caption`）在
浅色主题下低于 WCAG AA 4.5。这些是官方语义令牌本身的取值，本插件不另行覆盖。

## 已知限制

硬编码英文只覆盖内置清单。未收录文本和第三方插件内容保持原样，以避免误改用户正文。
PTC 模式的 `tools:sdk` 生成式 TypeScript 工具目录（由上游 `dsh-tools` 渲染器生成，
PTC 会话中模型的唯一工具声明）：**固定说明模板**（标题、首段、程序内说明、
bash 尾句、要点列表）分段翻译为中文；逐工具块的 **description 段落**复用工具说明
译文表（与发往模型的工具 schema 同一份译文与官方特征守卫）；声明里的**参数 JSDoc
注释**由 `SDK_PARAM_DESC_ZH`（`src/lib/prompt-zh-sdk-params.ts`）按上游
`collapseProse` 后的完整英文原文精确匹配翻译，上游改写任一字符即失配保持英文，
由升级审计发现。TypeScript 类型签名、参数名与枚举值按设计保留英文（模型的工具绑定），
未收录的工具块与文本保持原文。
后续方向是补充确认过的硬编码文本，并允许用户配置部分术语叫法。
