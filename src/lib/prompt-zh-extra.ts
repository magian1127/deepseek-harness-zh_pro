// 0.2.3 新增/变动的系统提示词与工具说明中文版（从 model-locale.ts 拆出，避免主文件继续膨胀）。
// 本表同时收纳**此前漏收的官方工具说明**（2026-12 补齐：im_*、stagehand_*、
// document_*、list_session/list_workspace、session_send_message、subagent_oar），
// 它们不是 0.2.3 新增，只是词典一直没有覆盖，模型请求里长期是整段英文。
// 这里只放**文本**：匹配键、段落规则与工具名映射由 model-locale.ts 组装。
// 所有译文保留代码标识符、API 名、参数名与专有名词原文；匹配失败时上游文本原样
// 通过（回退英文），绝不因为上游改版而丢内容。

/** 0.2.3 的 standard/ptc/cordis persona prefix：在 0.2.1 的一句话后面追加了
 *  「You help the user customize DeepSeek Harness itself.」。 */
export const PERSONA_PREFIX_023_EN =
  'You are a coding agent powered by the {{model}} model. You help the user customize DeepSeek Harness itself.'
export const PERSONA_PREFIX_023_ZH =
  '你是一个由 {{model}} 模型驱动的编码代理。你帮助用户定制 DeepSeek Harness 本身。'

/** timeline bundle 注册的 `timeline:planning` 段（0.2.2 起 standard 会话默认出现）。 */
export const TIMELINE_PLANNING_MATCH = '## Task planning with Timeline'
export const TIMELINE_PLANNING_ZH = [
  '## 用 Timeline 做任务规划',
  '',
  '在做实质性的多步工作之前，复用目标已有的任务树，或用 timeline_tree 新建一棵。按交付物分组，把大步骤拆成可检查的子任务。在关键节点用 timeline_tasks 更新叶子、随范围变化修订树。保留已完成的工作。',
  '',
  '在给出计划工作的最终答复前，先保存进度，并对该目标调用 timeline_pull。继续范围内可做的工作并重复检查。重新检查被阻塞的依赖一次，并记录剩余阻塞。只有在用户要求时才恢复已暂停的工作。',
  '',
  '拥有整棵共享任务树。委派前先保存任务。在任务分配与改派中写明「Timeline: tree=<id>; tasks=<ids>」、范围与完成标准。转达相关讨论与暂停/继续请求。保存 worker 的进度与阻塞，确认结果后再把任务标为完成，并自己保存共享回复。等待 worker 时保存进度并让出回合。',
  '',
  '间隔报告在启用时独立运行。回复聚焦用户的工作。',
  '',
  '仅对 Timeline 任务树内容，用简体中文写标题、描述、进度说明、结果与讨论回复。其它工作与会话遵循用户的语言指令。',
].join('\n')

/** timeline bundle 的子代理 worker 形态 `timeline:planning` 段（DSH 0.4.1）。 */
export const TIMELINE_PLANNING_WORKER_MATCH = '## Shared task planning'
export const TIMELINE_PLANNING_WORKER_ZH = [
  '## 共享任务规划',
  '管理者拥有共享 Timeline 任务树。在里程碑、遇到阻塞与完成时，通过普通代理消息向父会话汇报分配到的树/任务 ID、已验证的结果以及剩余工作。在第一个检查点主动询问缺失的 ID。在安全检查点遵循最新的任务分配与暂停/继续请求。把讨论发现发给父会话，由其保存共享回复。如果你进一步委派任务，沿用相同的引用。',
].join('\n')

/** PTC `run_code` 工具顶层 description 的分段替换表（DSH 0.4.1）。
 * 0.4.1 将 Web/Desktop/headless 默认模式切换为智能体模式（`ptc`），并把
 * ptc-runtime-node 收敛为唯一 `scoped-repl` 模式：`run_code` 的 description 动态
 * 拼接 flavor 头 + ~2KB scoped-repl 执行规则 + 目录句 + 本地/远端沙箱升级指引。
 * 必须逐段忠实翻译、保留所有执行规则，绝不可用短句整段覆盖把规则吞掉。 */
export const RUN_CODE_DESC_REPLACEMENTS: ReadonlyArray<{ en: string; zh: string }> = [
  {
    en: 'Execute a TypeScript program against the available tools. Takes two required arguments: `code`, the program to execute, and `description`, a short summary of what the program does. Call tools as `await tools.name(args)` per the declarations in the system prompt. Show selected text and images with inspect(...values).',
    zh: '对可用工具执行一段 TypeScript 程序。接受两个必填参数：`code`（要执行的程序）与 `description`（程序用途的简短摘要）。按系统提示词中的声明以 `await tools.name(args)` 调用工具。用 inspect(...values) 展示选定的文本与图像。',
  },
  {
    en: 'Execute a TypeScript program against the available tools. Takes two required arguments: `code`, the BODY of an async function (erasable syntax only; top-level `await` and `return` work), and `description`, a short summary of what the program does. Call tools as `await tools.name(args)` per the declarations in the system prompt. Show selected text and images with inspect(...values).',
    zh: '对可用工具执行一段 TypeScript 程序。接受两个必填参数：`code`（异步函数体，只接受可擦除语法，支持顶层 `await` 与 `return`）与 `description`（程序用途的简短摘要）。按系统提示词中的声明以 `await tools.name(args)` 调用工具。用 inspect(...values) 展示选定的文本与图像。',
  },
  {
    // 兼容 0.2.1–0.3.x 历史形态（无 scoped-repl 拼接段）。
    en: 'Execute a TypeScript program against the available tools. Takes two required arguments: `description`, a short summary of what the program does, and `code`, the program to execute. Call tools as `await tools.name(args)` per the declarations in the system prompt. Curate the program output. Image-bearing subtool results are attached after the run.',
    zh: '对可用工具执行一个 TypeScript 程序。接受两个必填参数：`description`（程序用途的简短摘要）与 `code`（要执行的程序）。按系统提示词中的声明以 `await tools.name(args)` 调用工具。请自行筛选程序输出。含图像的子工具结果在运行结束后附加。',
  },
  {
    en: ' The program contains TypeScript REPL statements; only erasable syntax is accepted, with no enum or namespaces. Type annotations are advisory. Top-level declarations and await are supported; top-level return is not supported.',
    zh: ' 程序包含 TypeScript REPL 语句；只接受可擦除语法，不支持 enum 与 namespace。类型标注是建议性的。支持顶层声明与 await；不支持顶层 return。',
  },
  {
    en: ' Use inspect(...values) to display output. Do not use console. Use the raw form of a template literal only for short text whose backslashes must stay exactly as written, such as a regular expression; write other text, in particular file contents and commands, as ordinary strings. Write file contents as an array of quoted strings, one line each, joined with newlines; never as one template literal.',
    zh: ' 用 inspect(...values) 展示输出。不要用 console。只对反斜杠必须逐字保留的短文本（例如正则表达式）使用模板字面量的原始形式；其它文本，尤其是文件内容与命令，写成普通字符串。文件内容写成带引号字符串的数组，一行一项，用换行连接；绝不要写成单个模板字面量。',
  },
  {
    en: ' The program runs in strict mode: assigning an undeclared name throws, so use globalThis for intentional globals; eval and new Function are unavailable. Variables, functions, and imported modules remain in memory for this Agent across calls. Each call runs one program in its own top-level scope. Its top-level let, const, var, class, and function declarations, and the names it received from earlier programs, are copied into the top-level scope of later programs: later programs receive copies of these variables, not references to them, so an object they hold is still shared. In one program, either use a copied name or declare it again; do not declare a name and also use its copied value. Assigning to a copied name, even one declared with const, changes only this program\'s copy, which later programs receive. Do not declare var inside blocks; a block-level var changes which value later programs copy. Functions and still-running code from earlier programs keep the values they captured, and assignments they make later are not copied; keep shared mutable state in objects. If a program fails before a declaration of an existing name finishes, later programs keep that name\'s earlier value.',
    zh: ' 程序在严格模式下运行：给未声明名称赋值会抛错，因此有意创建全局变量请用 globalThis；eval 与 new Function 不可用。变量、函数与导入的模块在此 Agent 的多次调用之间保留在内存中。每次调用在一个独立的顶层作用域里运行一个程序。它的顶层 let、const、var、class 与 function 声明，以及它从更早程序收到的名称，会被复制到后续程序的顶层作用域：后续程序拿到这些变量的副本而不是引用，因此它们持有的对象仍然共享。在一个程序里，要么使用复制的名称，要么重新声明它；不要既声明一个名称又使用它的复制值。给复制的名称赋值（即使它是用 const 声明的）只会改变本程序的副本，后续程序拿到的是该副本。不要在块内声明 var；块级 var 会改变后续程序复制的值。更早程序里的函数与仍在运行的代码保留它们捕获的值，之后的赋值不会被复制；共享可变状态请放在对象里。如果某个程序在完成某个既有名称的声明之前失败，后续程序保留该名称更早的值。',
  },
  {
    en: ' Use await import(...) for modules; require and module are unavailable. Relative import specifiers resolve from the working directory of this environment\'s first program, while process.cwd() and relative file paths follow each program\'s working directory. Direct filesystem access follows the environment\'s launch-time sandbox policy; process.env starts empty.',
    zh: ' 模块用 await import(...)；require 与 module 不可用。相对导入说明符从本环境第一个程序的工作目录解析，而 process.cwd() 与相对文件路径跟随每个程序的工作目录。直接文件系统访问遵循环境启动时的沙箱策略；process.env 初始为空。',
  },
  {
    en: ' Module loading (import, require, and module), WebAssembly, Web/network APIs (including fetch), and Node APIs (including process and Buffer) are unavailable.',
    zh: ' 模块加载（import、require 与 module）、WebAssembly、Web/网络 API（含 fetch）以及 Node API（含 process 与 Buffer）均不可用。',
  },
  {
    en: ' Timeout and cancellation results say whether retained variables were preserved or cleared. Restart, sandbox changes, or process failure clears them. Recreate missing variables and resources; conversation history does not restore state. Earlier mutations and tool effects are not rolled back. Approved sandbox escalations use a fresh environment and discard its variables afterward. Await tools and cleanup before the program ends; unfinished tools reject. After completion, timeout, or cancellation, new tool calls are rejected and captured output is discarded; background work may still change state. Await child-process completion before the program ends; raw output belongs to the active evaluation.',
    zh: ' 超时与取消结果会说明保留的变量是被保留还是被清除。重启、沙箱变更或进程失败会清除它们。重建缺失的变量与资源；对话历史不会恢复状态。更早的变更与工具效果不会被回滚。已批准的沙箱升级使用全新环境，之后丢弃其变量。程序结束前 await 工具并完成清理；未完成的工具会拒绝。完成、超时或取消后，新的工具调用会被拒绝，捕获的输出被丢弃；后台工作仍可能改变状态。程序结束前 await 子进程完成；原始输出属于当前活动的求值。',
  },
  {
    en: ' Each program starts in the Session\'s current directory. Running programs keep their initial directory.',
    zh: ' 每个程序从 Session 的当前目录开始。运行中的程序保持其初始目录。',
  },
  {
    en: ' A sandbox escalation approves this complete program and its nested tool calls for one execution only. Request wider access only after evidence of a denial. Earlier effects may already have completed: inspect them before explicitly retrying. Programs are never replayed automatically.',
    zh: ' 沙箱升级仅批准这一个完整程序及其嵌套工具调用执行一次。只在有拒绝证据后才请求更宽访问。更早的效果可能已经完成：显式重试前先检查它们。程序绝不会被自动重放。',
  },
  {
    en: ' Remote-host escalation approves only bound tools on that host; this program stays in its local standing sandbox mode, so re-escalating run_code will not widen local access. Use bound remote tools or ask the user to switch the session permission mode instead. Earlier effects may already have completed: inspect them before explicitly retrying. Programs are never replayed automatically.',
    zh: ' 远端主机升级仅批准该主机上的绑定工具；本程序仍处于本地常驻沙箱模式，因此重新升级 run_code 不会扩大本地访问权限。请改用已绑定的远端工具，或请用户切换会话权限模式。更早的效果可能已经完成：显式重试前先检查它们。程序绝不会被自动重放。',
  },
]

/** codegraph MCP 服务器自带的说明。逐段替换，保留服务器尾部动态追加的版本提示。 */
export const CODEGRAPH_SECTION_REPLACEMENTS: ReadonlyArray<{ en: string; zh: string }> = [
  {
    en: '# Codegraph — available (per-project; pass projectPath)',
    zh: '# Codegraph —— 可用（按项目使用；传 projectPath）',
  },
  {
    en: 'Codegraph is a SQLite knowledge graph of a codebase\'s symbols, edges, and\nfiles (30+ languages): one `codegraph_explore` call returns the verbatim, line-numbered source\nof the relevant symbols PLUS the call paths between them and a blast-radius\nsummary — replacing a grep + Read loop with one round-trip.',
    zh: 'Codegraph 是一个代码库符号、边与文件的 SQLite 知识图谱（支持 30+ 语言）：\n一次 `codegraph_explore` 调用会返回相关符号的逐字源码（带行号），以及它们之间的\n调用路径与影响范围摘要——用一次往返替代 grep + Read 的循环。',
  },
  {
    en: 'This server started somewhere with no `.codegraph/` of its own, so there is no\ndefault project — but the tools are available and work **per project**:',
    zh: '本服务器启动的位置没有自己的 `.codegraph/`，因此没有默认项目——但工具仍然可用，按**项目**分别生效：',
  },
  {
    en: '- To query a project that HAS a `.codegraph/` index (e.g. a service inside a\n  monorepo, or a second repo), pass its path as `projectPath` to\n  `codegraph_explore` (and any other codegraph tool). Codegraph resolves the\n  nearest `.codegraph/` at or above that path and answers from it — for as many\n  projects as you like in one session.',
    zh: '- 要查询**已有** `.codegraph/` 索引的项目（例如 monorepo 里的某个服务，或第二个仓库），\n  把它的路径作为 `projectPath` 传给 `codegraph_explore`（以及其它 codegraph 工具）。\n  Codegraph 会从该路径向上找最近的 `.codegraph/` 并用它回答——同一会话里可以查任意多个项目。',
  },
  {
    en: '- For a project with no `.codegraph/`, use your built-in tools (Read/Grep/Glob)\n  for that project. Indexing is the user\'s decision — don\'t run it yourself, but\n  if it comes up they can run `codegraph init` in a project to enable codegraph\n  there (a new index is picked up live, no restart).',
    zh: '- 没有 `.codegraph/` 的项目，直接用你的内置工具（Read/Grep/Glob）查询。是否建索引由用户决定——\n  不要自己运行；如果用户问起，可以在项目里运行 `codegraph init` 启用 codegraph\n  （新索引会被实时识别，无需重启）。',
  },
]

/** 0.2.3 新增或改名的工具说明。键为工具名，值为中文 description。 */
export const TOOL_DESC_ZH_EXTRA: Record<string, string> = {
  timeline_tree: '启动并选中一棵新的任务树，或为当前目标选中一棵已有任务树。用 timeline_tasks 增加或编辑任务。',
  timeline_tasks: '对同一棵任务树里的任务做补丁式更新。新增分支时把父任务与子任务放在同一批次里。分组的状态与进度由叶子推导。批次是原子的，未提到的任务与字段保持不变。\n\n任务写法：标题简短、面向结果。把交付物拆成可检查的子动作。用 note 写结果或阻塞。用 details 写证据、限制与对目标的影响。解释不熟悉的名字，并说明有意义的度量反映了什么。只有当计数能回答用户的问题时才写计数。',
  timeline_pull: '在关闭当前目标前检查还剩什么。按优先级返回活跃或待处理的叶子；没有可做的叶子时返回被阻塞的叶子。已暂停的叶子只计数、不会被建议。',
  timeline_read: '读取选中的计划、它的讨论以及最多三份最近的报告。用 task 过滤查看某个任务的细节，或用 status 查看简短的叶子列表。只传 report 或 annotation 可按 ID 读取一份报告或讨论。',
  timeline_reply: '在处理完一个讨论后保存一条回复。对于暂停或继续请求，先在受影响的叶子上记录请求的状态再确认，或者回复阻塞原因。只回复不会改变任务状态。',
  cordis_inspect: '在编写或配置插件前检查运行时 API。省略 query 可发现 provider、方法与输入 schema；然后查询该目录中的一个确切条目。只读：不能调用业务 Service 方法或修改运行时。客户端查询需要已连接的页面。',
  enter_worktree: '把本会话的工作目录切换到它所在检出的一个 Git worktree。已存在同名 name 的 worktree 就直接进入。否则从本地 commit、branch 或 tag 创建新分支与 worktree，未提交的文件留在源检出。exit_worktree 返回源检出。',
  exit_worktree: '把本会话的工作目录从它所在的 worktree 切回它进入该 worktree 时的检出，并报告离开的 worktree。worktree 与其分支保留。',
  mcp__codegraph__codegraph_explore: '首选工具——几乎任何问题都先调用它，或在改代码前调用：X 是怎么工作的、架构、某个 bug、X 在哪/是什么、浏览某个区域，或你即将改动的符号。用一次有上限的调用返回相关符号的逐字源码（按文件分组；等价于 Read——把展示的源码视为已读，不要重新打开这些文件），以及它们之间的调用路径。query 可以是自然语言问题，也可以是一组符号/文件名。通常这是你唯一需要的一次调用——上下文更准确，token 与往返次数远少于 search/Read/Grep 循环。',
  codex_image_generate: '当用户要求输出图像时生成或编辑图像。从用户指定的项目文件、会话附件或此前的工具结果里选择相关参考。用 read_image 检查本地候选，只把选中的图像放进 referenceImages。已有 attachmentId 可直接使用。独立的文生图不要传参考。带编号标注时，同时给出干净的原图与位置指引，描述改动与坐标，并在输出里去掉标记。缺少必需的参考时先询问，不要用无关图像或纯文本生成来替代。',
  codex_subscription_preferences: '读取 Codex 订阅的回复偏好。只有当用户要求修改这些设置时才更新已保存的默认值。保存前 DSH 会请求审批。',
  codex_quota: '读取本对话推理账户的剩余 Codex 额度。返回窗口长度（秒）、剩余百分比、可选的重置时间以及读取时间（UTC）。空窗口表示未报告任何额度数据。',
  cua: '检查桌面访问权限，选择应用与窗口，读取辅助功能状态，截取屏幕或派发输入。使用 getApp 返回的 appHandle；操作后通过读取最新状态进行验证。',
  cua_run_code: '运行一段 TypeScript 程序来观察与操作桌面应用。全局 cua 对象已就绪；跨调用保留应用与窗口对象。其它会话工具直接在 cua_run_code 之外调用。用 inspect(...values) 展示选定的文本与图像。程序包含 TypeScript REPL 语句；只接受可擦除语法，不支持 enum 与 namespace。类型标注是建议性的。支持顶层声明与 await；不支持顶层 return。用 inspect(...values) 展示输出。不要用 console。只对反斜杠必须逐字保留的短文本（例如正则表达式）使用模板字面量的原始形式；其它文本，尤其是文件内容与命令，写成普通字符串。文件内容写成带引号字符串的数组，一行一项，用换行连接；绝不要写成单个模板字面量。程序在严格模式下运行：给未声明名称赋值会抛错，因此有意创建全局变量请用 globalThis；eval 与 new Function 不可用。变量、函数与导入的模块在此 Agent 的多次调用之间保留在内存中。每次调用在一个独立的顶层作用域里运行一个程序。它的顶层 let、const、var、class 与 function 声明，以及它从更早程序收到的名称，会被复制到后续程序的顶层作用域：后续程序拿到这些变量的副本而不是引用，因此它们持有的对象仍然共享。在一个程序里，要么使用复制的名称，要么重新声明它；不要既声明一个名称又使用它的复制值。给复制的名称赋值（即使它是用 const 声明的）只会改变本程序的副本，后续程序拿到的是该副本。不要在块内声明 var；块级 var 会改变后续程序复制的值。更早程序里的函数与仍在运行的代码保留它们捕获的值，之后的赋值不会被复制；共享可变状态请放在对象里。如果某个程序在完成某个既有名称的声明之前失败，后续程序保留该名称更早的值。模块用 await import(...)；require 与 module 不可用。相对导入说明符从本环境第一个程序的工作目录解析，而 process.cwd() 与相对文件路径跟随每个程序的工作目录。直接文件系统访问遵循环境启动时的沙箱策略；process.env 初始为空。超时与取消结果会说明保留的变量是被保留还是被清除。重启、沙箱变更或进程失败会清除它们。重建缺失的变量与资源；对话历史不会恢复状态。更早的变更与工具效果不会被回滚。已批准的沙箱升级使用全新环境，之后丢弃其变量。程序结束前 await 工具并完成清理；未完成的工具会拒绝。完成、超时或取消后，新的工具调用会被拒绝，捕获的输出被丢弃；后台工作仍可能改变状态。程序结束前 await 子进程完成；原始输出属于当前活动的求值。每个程序从 Session 的当前目录开始。运行中的程序保持其初始目录。沙箱升级仅批准这一个完整程序及其嵌套工具调用执行一次。只在有拒绝证据后才请求更宽访问。更早的效果可能已经完成：显式重试前先检查它们。程序绝不会被自动重放。',
  codex_sketch: '用原生可编辑笔画与图层编辑本会话的草图板。用于 @sketch 请求以及对该画作的显式后续修改。工具栏的画笔按钮用于手动绘制；不要要求用户去打开它。先用 inspect 取 runId、documentId、revision 与命令参考。尽可能用 svg 操作绘制：每个阶段一份 SVG 文档（path、形状、组、变换；参考 inspect 给出的说明）比手工摆笔画快得多、也丰富得多，并且仍会变成原生可编辑笔画。画出层次而不是平涂：天空、皮肤、金属与玻璃用真正的线性/径向渐变（fill="url(#id)"），发光、阴影、雾气与远处的东西用 feGaussianBlur 滤镜（软边），光线来自一致的方向，每个形体都有更暗的暗部、更亮的高光与反射光边缘。用 svg 画出每一层的形状、头发、衣物与文字轮廓；stroke 命令只用于小修正与原生文本。按原子批次应用，并在阶段之间 preview。参照参考图画时，从本会话里选相关图像（包括此前生成的图像），在 inspect 之后用它的 attachmentId 调用一次 reference，把它作为隐藏图片层放到画板上。要忠实复现参考图，就分阶段由大到小自己画：1）写一个简短计划（各部件、绘制顺序、大致位置与尺寸），用 preview 的网格、measure 的 palette 与 regions 读比例、关键位置与主要颜色，并用 scan 沿若干行与列找出精确边缘；2）用填充形状铺出剪影与大的色块（头发、衣物、皮肤、背景）；3）每次 apply 后读进度（error、previous error、worst cells），用 preview 的 side 或 diff 模式、box 放大某个部位看哪里不对；4）先修最差的区域（位置与尺寸优先于颜色，颜色优先于细节），5）再做明暗，然后轮廓与小细节（眼睛、耳机、图案）。用 measure 在参考图上取点读精确颜色，不要猜。如果某个阶段让 error 上升或看起来不对，就撤销它而不是继续覆盖。整幅图大致正确后，按区域做精修，而不是停手：把画面拆成部件（人物：头与脸、每块头发、躯干、每条手臂、每条腿、鞋与小配件）。对每个部件，调用 preview 的 side 模式、box 指向该部件并打开网格（放大到 3 倍以内），把参考图与画作并排看，然后用 box 在同一部件上 measure、沿边缘 scan 读精确位置；列出最大的三处差异（边缘位置、尺寸、颜色、缺失细节），用针对性的对象更新或替换形状修掉并检查进度。某个部件的误差不再下降，或放大后的对比看起来一致，就算完成，然后进入下一个部件。结束前至少把每个部件过一遍，绝不要在第一次完整草稿时停下。当每个部件都过了一遍且误差不再改善时停止。画板上放着参考图时，绘制期间保持它的图层隐藏（compare 仍会显示它），用 preview 网格量出关键位置，先画大形状，每个阶段后检查 preview compare 并在加细节前修掉最大偏移。对于头发丝、蕾丝这类重复细节，用脚本生成 SVG，不要逐个手放。画完后调用 finish 保存完成的草稿并释放编辑锁。save 只是检查点。关闭画板不会停止绘制。如果用户停止绘制，不要重试。绝不生成 AI 图像或发送消息。finish 把保存的画作作为原生图像附件返回并显示在 DSH 里。引用该附件；绝不要编造 Markdown 图片 URL，也不要把 shell 输出/日志路径当成图片。inspect 会为本会话启动画板；如果本会话正在前台，画板会自动打开。用户切换会话时绘制在后台继续，其它会话也可以独立绘制。超时后先 inspect 再重试；只有在同一个请求下才复用完全相同的 requestId。',
  // ---- 此前漏收的官方工具（2026-12 补齐）：与 0.2.3 无关，属词典覆盖缺口 ----
  // 来源：packages/experimental/im（IM 集成）。
  im_history: '读取你可能读的一个 IM 会话中一页有界的消息。用 before 翻更早的消息、用 after 翻更新的消息，两个游标都是 seq 号。',
  im_members: '列出你可能读的一个会话的成员，每个成员都带可用于提及的 markdown：提及会指向平台用户 id 并显示其名称。用 query 过滤，而不是手工翻页。',
  im_read: '读取你可能读的 IM 会话中的一条消息：发送者、时间、文本、引用与媒体标签。',
  im_read_file: '把某个媒体标签（例如 [文件 #12.2 report.pdf]）对应的文件保存到你的工作区，并返回可用文件工具打开的路径。',
  im_read_image: '读取某个媒体标签（例如 [图片 #12.1]）对应的图片并查看。',
  im_reply: '向一个你可能写的 IM 会话中的某条消息发布一条引用它的 markdown 回复；回复位于线程或话题中的消息时会留在该处。',
  im_send: '向一个你可能写的 IM 会话发布一条 markdown 消息。返回投递状态：confirmed、failed、uncertain 或 partial。',
  im_send_file: '把一个本地文件以图片、视频、音频或文件消息的形式发布到一个你可能写的 IM 会话；消息类型由扩展名决定。',
  // 来源：packages/session/tool-session-control（Web Session 控制器激活后出现）。
  session_send_message: '向一个独立会话发送消息。只有当用户明确要求你给另一个会话发消息时才使用本工具。',
  // 来源：packages/experimental/browser-use-stagehand-native（Stagehand 浏览器自动化）。
  stagehand_act: '用已配置的 Stagehand 模型执行一个自然语言浏览器操作。',
  stagehand_extract: '用已配置的 Stagehand 模型与可选的 JSON Schema 提取页面数据。',
  stagehand_navigate: '把 Stagehand 浏览器标签页导航到一个 URL。',
  stagehand_observe: '用已配置的 Stagehand 模型查找与某条指令匹配的浏览器操作。',
  stagehand_screenshot: '截取 Stagehand 标签页的截图用于视觉检查。',
  stagehand_tabs: '列出、创建、选择或关闭一个 Stagehand 浏览器标签页。',
  // 来源：packages/deliverables/tool-document（Office 套件；加载 Office skill 后声明）。
  document_convert: '把文档转换为另一种格式。返回一个临时文件，用 shell 复制到目标位置。',
  document_recalculate: '重新计算电子表格公式。返回一个临时工作簿，用 shell 复制到目标位置。',
  document_render: '把文档页面、幻灯片或工作表区域渲染为可查看的图像。',
  // 来源：packages/session-query/tool-session-list。
  list_session: '按最近一次人类提示时间列出非子代理会话，最新在前，然后按 ID 排序。返回 ID、可用标题，以及 ISO 格式的创建与更新时间。缺少活动元数据时使用创建时间；不可用的标题为 null。',
  list_workspace: '按注册顺序列出工作区，包括空工作区。返回 ID、标题、路径，以及创建与更新时间。',
  // 来源：packages/experimental/tool-subagent-oar（外部代理委派：codex / claude 运行时）。
  subagent_oar: '把一个自包含任务委派给已配置的外部代理。每次调用可选择其运行时。子代理在自身上下文里工作，看不到本对话。本工具返回子代理的名称；稍后的完成通知会包含其最终答案。子代理不接受后续消息。同时启动独立任务，并在它们运行时继续有用的工作。当只剩下等待它们的结果时，结束本轮而不是轮询。',
}

/** CUA 工具指导段（`computer-use:dsh-cua`），DSH 0.4.0-alpha.1 的 Windows 渲染文本。
 * 同一版本有两种变体：系统输入可用 / 被用户在 Computer Use 设置中禁用——
 * 干扰等级首句、审批段、鼠标与键盘签名、SendInput 说明、等待间隔都不同。
 * 由 model-locale 对整段英文算 SHA-256 精确匹配后选用对应译文；上游任何改动
 * （新增规则、改签名、调整标点）都会使哈希落空 → 保持英文并被升级审计发现，
 * 不再用旧静态译文遮住新规则。哈希覆盖规范化 CRLF→LF 后的整段文本。 */
export const CUA_SECTION_ZH_040_ENABLED = [
  "Windows：辅助功能树操作仅在窗口级可用。模拟鼠标与键盘输入也仅在窗口级可用。支持的修饰键：ctrl、alt、shift、win。control 是 ctrl 的别名。",
  "",
  "用 cua 观察与操作原生应用。始终先用 cua.getCapabilities() 确认当前平台是否提供某个 API；它报告的能力优先于这些说明里的可用性描述。所有方法都是异步的。动作只报告派发证据，不代表已完成。若 sessionLocked 为 true 或操作报告 SESSION_LOCKED，停止 UI 操作并请用户解锁桌面会话；null 或未知表示要先确认存在可用且未锁定的桌面会话。cua.getApp 会请求用户同意；如果访问被拒绝或撤销，在用户明确允许另一请求之前停止使用该应用，绝不绕过拒绝或改用其它工具来回避。没有新的观察时，绝不重放不确定的输入。",
  "",
  "Computer Use 动作有四个干扰等级：",
  "",
  "1. **等级 1 — 系统输入。** 该动作使用系统鼠标或键盘，可能打断用户自己的输入。你可以请求系统输入。",
  "2. **等级 2 — 前台焦点。** 激活目标应用会把焦点从用户当前窗口移走。这不会弹出审批提示。",
  "3. **等级 3 — 后台窗口恢复。** 恢复最小化窗口会改变桌面布局而不获取焦点。其它窗口仍可能遮挡它。",
  "4. **等级 4 — 无干扰。** 该动作在后台运行，不恢复窗口、不获取焦点，也不使用系统鼠标或键盘。",
  "",
  "使用能完成任务的最低干扰动作。先从后台开始。当前辅助功能树中的控件有你需要默认动作时，优先用 invoke(id) 而不是 click(id) 或坐标点击。invoke 通常不需要激活应用，也绝不移动指针。若最小化窗口必须可见，用 window.show() 在后台恢复它（等级 3）并检查其状态。只有当操作需要前台（等级 2）时才用 app.activate()；先说明焦点切换。",
  "",
  "系统键盘或鼠标输入是最具干扰性的选项（等级 1）。只有当干扰更低的动作无法完成任务时，才传 useSystemInput: true。省略该选项或传 false 使用提供方默认。启用审批时，第一次显式系统输入会请求权限；否则立即执行。审批问题会打断用户；批准或拒绝持续到本会话关闭或 DSH 重启。审批不改变后续调用：每次系统操作都要传 true。如果用户关闭请求，仅在用户再次要求时再问。等待未完成的请求结束后再继续。子代理不能请求系统输入。",
  "",
  "调用 inspect(...values) 展示选定的观察结果。",
  "",
  "签名展示 await 之后的解析返回值。ActionResult = { dispatched: boolean, foregroundChanged?: boolean | null }；未采样时省略 foregroundChanged，采样不可用时为 null。JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }；数值必须有限。App 是应用对象，带只读的 app.appHandle: string（不透明）以及下方列出的 app 级方法。Window 是窗口对象，带只读的 window.windowId: string 以及下方列出的 window 级方法。窗口 ID 是提供方发出的不透明字符串；原样保留它们。",
  "",
  "CuaAppInfo = { id: string, displayName: string, identity: string | null, isRunning: boolean, pid?: number }。把 id 原样传给 cua.getApp。对共享同一 id 的条目，在可用时原样传 identity 或 String(pid)，以选择目标条目。Windows 应用 ID 是不透明的选择器。原样复制返回的 id；不要从应用名或可执行文件构造 ID。托管多个应用的可执行文件需要具体的返回 id。Windows 记录的 identity 为 null。",
  "",
  "支持的修饰键名称取决于平台与操作；见平台指导。",
  "",
  "设置与发现：",
  "- cua.getCapabilities() -> { platform: string, permissions: { accessibility: boolean, screenRecording: boolean }, appLevelAccessibility: boolean, systemInput: boolean, keyboard: ('app' | 'window')[], sessionLocked: boolean | null, methods: string[], coordinateSpace: 'screenshot-pixels', browser: false } —— 在不请求权限的情况下查看报告的 permissions、sessionLocked、methods 与 keyboard 作用域。",
  "- cua.listApps() -> CuaAppInfo[] —— 列出提供方暴露的运行中应用。Windows 聚合当前 Windows 会话中符合条件的可见顶层窗口。",
  "- cua.findApps(query: string | null) -> CuaAppInfo[] —— query 是用于可发现应用（含已停止的应用）的部分匹配搜索串。发现不会启动应用。传空字符串或 null 列出全部可发现应用，不限制匹配数。非空查询匹配过多会拒绝而不是截断。纯空白查询会被拒绝；字符串不做 trim。响应大小与操作时限仍然生效。Windows 搜索 StartApps 中列出的已安装应用。该列表可能不完整；找不到应用时询问用户其位置。绝对 .exe 路径也可直接查询。",
  "- cua.getState() -> { apps: CuaAppInfo[], browsers: [] } —— 返回 listApps() 的运行中应用列表，以及空的浏览器列表。",
  "- cua.getApp(selector: string) -> App —— 用返回的 id 或非空 identity，或在支持时用精确名称、bundle ID 或绝对路径选择应用，并返回，不读取辅助功能树、不激活窗口。如果应用未运行，会隐式调用 launch() 在后台启动它。传 listApps 或 findApps 返回的精确 id，或已存在的绝对 .exe 路径。同意后，isRunning: false 的应用会被启动。应用窗口可能在启动后几秒才出现，并可能属于不同的应用 ID。短暂等待后刷新 getWindows；需要时用 listApps 或 findApps 定位并选择所属应用，再选择其窗口。",
  "- app.getWindows() -> { windowId: string, appName: string, title: string, bounds: { x: number, y: number, width: number, height: number }, isOnScreen: boolean, onCurrentSpace: boolean | null }[] —— 用全局原生边界枚举窗口；onCurrentSpace 为 null 表示 Space 归属未知。",
  "- app.getWindow(windowId: string) -> Window —— 用 getWindows 返回的 ID 选择窗口，不读取辅助功能树。使用目标应用的 ID；窗口校验遵循平台规则。",
  "- app.launch() -> ActionResult —— 仅当任务需要新的应用实例时使用。要与 cua.getApp() 选中的应用交互，直接使用返回的 App，例如 app.getWindows()。单实例应用可能只会激活已有实例。启动的实例可能关联不同的应用 ID。",
  "- app.activate() -> ActionResult —— 请求显式前台激活；仅在需要前台访问时使用。",
  "- app.show() -> { dispatched: boolean, windowId: string | null, foregroundChanged: boolean | null } —— 显示应用窗口。用返回的 windowId 选择它。",
  "- window.show() -> { dispatched: boolean, windowId: string | null, foregroundChanged: boolean | null } —— 显示指定窗口。",
  "",
  "## 辅助功能树",
  "按平台可在应用级或窗口级使用。",
  "",
  "使用元素 id 之前先显式读取 getAccessibilityTree。选择与截图不会读取或替换当前辅助功能快照。元素 id 是最近一次成功树里的不透明字符串；对象门面在重复的应用与窗口对象之间为每个应用保留一份当前快照，新的读取会替换它，读取失败会使上一份失效。同一个字符串可能出现在不同元素上，因此不要盲目复用旧 id；元素操作不会回退到指针输入或键盘输入。",
  "- getAccessibilityTree(options?: { includeMenus?: boolean, details?: boolean, showDiff?: boolean, maxElements?: number, maxDepth?: number }) -> string —— 为单次读取设置节点数或深度。Windows 接受 maxElements 1 到 10000、maxDepth 1 到 100。省略限制时使用提供方设置；maxDepth=1 只包含窗口根节点。树被截断时，用更窄的窗口或提高相应限制。includeMenus 展开菜单内容。元素 ID 是 UI Automation RuntimeIds，格式为斜杠分隔的整数字符串，例如 \"12/345/6\"。把完整字符串原样作为 elementId 传入。每个元素列出它支持的所有模式，而不是动作名。Disabled 是观察到的状态，不是禁止尝试操作。",
  "- listActions(elementId: string) -> string[] —— 列出元素声明的动作。动作使用大小写敏感的 Pattern.Action 名称，例如 \"Invoke.Invoke\"、\"Toggle.Toggle\" 与 \"ExpandCollapse.Expand\"。每个模式有一组已知的原生 UI Automation 操作。一个模式可以暴露多个动作。直接使用已声明模式中已知的操作；需要确认暴露的操作时调用 listActions。查询方法不能通过 performAction 暴露。",
  "- getActionSchema(action: string) -> JSON Schema —— 查询某个动作的参数 schema。",
  "- invoke(elementId: string) -> ActionResult —— 调用元素的默认动作；没有默认动作时 dispatched 为 false。提供方会为知名模式选择默认动作。失败的操作不会改用另一种模式或模拟输入重试。",
  "- performAction(elementId: string, action: string, argument?: JsonValue) -> ActionResult —— 用可选的直接 JSON 参数执行一个已观察到的动作。使用精确的 Pattern.Action 名称。无参数的操作省略 argument 或传 null。单个参数直接传其 JSON 值；多个参数用原生名称作为对象传。枚举值使用其精确名称字符串。示例：await win.performAction(id, \"Value.SetValue\", \"hello\"); await win.performAction(id, \"Window.SetWindowVisualState\", \"Normal\"); await win.performAction(id, \"Transform.Resize\", { width: 800, height: 600 })。",
  "- setValue(elementId: string, value: JsonValue) -> ActionResult —— 写入控件值。",
  "- selectText(elementId: string, text: string, options?: { prefix?: string, suffix?: string, selectionType?: 'text' | 'cursor_before' | 'cursor_after' }) -> ActionResult —— 选中一处字面出现，或把光标放到它旁边，用相邻上下文消歧。",
  "",
  "## 截图",
  "截图时使用显式窗口。",
  "- getScreenshot() -> Image —— 把选中的窗口截取为存储图像，带只读的 attachmentId、path、width 与 height。把选中的截图传给 inspect(...values) 展示；从 window.windowId 读取窗口 ID。",
  "",
  "## 模拟鼠标",
  "指针输入使用显式窗口。像素位置需要有截图。归一化位置需要该窗口的 getAccessibilityTree 或截图。",
  "- mouseMove(target: string | [number, number], options?: { normalized?: boolean, moveBy?: true, useSystemInput?: boolean }) -> { dispatched: boolean, foregroundChanged?: boolean | null, hoverRoute: 'accessibility' | 'system-pointer' | 'window-message', systemPointerMoved: boolean } —— moveBy: true 时不需要截图或辅助功能树。使用带符号 32 位整数作为 [dx, dy]。正 x 向右、正 y 向下。moveBy 与 normalized 不能同时使用。hoverRoute 标识投递路径。systemPointerMoved 报告请求的指针移动，而不是最终位置。后续调用不会恢复它。在 Windows 上，窗口定向的 moveBy 使用物理像素并自动考虑目标窗口的 DPI。每次移动从客户区中心开始并钳制在边缘内。使用 moveBy 时，useSystemInput 要与按住的鼠标键匹配。",
  "- toggleMouse(mouseButton: 'left' | 'right' | 'middle', direction: 'down' | 'up', options?: { useSystemInput?: boolean }) -> ActionResult —— 在当前指针位置按住或释放指定鼠标键，不移动它。不接受坐标。传 'up' 立即释放已按住的键。",
  "- click(target: string | [number, number], options?: { mouseButton?: 'left' | 'right' | 'middle', clickCount?: 1 | 2, modifiers?: Modifier[], holdMs?: number, normalized?: boolean, useSystemInput?: boolean }) -> ActionResult —— 点击元素 id 或点，或执行左键双击；holdMs 控制每次按下的持续时间。",
  "- scroll(options: { x: number, y: number, deltaLinesX: number, deltaLinesY: number, normalized?: boolean }) -> ActionResult —— 在某个点滚动；增量是 -10 到 10 的整数且至少一个非零，正值显示上方或左侧的内容。",
  "- drag(from: [number, number], to: [number, number], options?: { mouseButton?: 'left' | 'right' | 'middle', modifiers?: Modifier[], normalized?: boolean, useSystemInput?: boolean }) -> ActionResult —— 在同一个窗口的两点之间拖动。",
  "",
  "字符串目标是元素 id；坐标目标是 [x, y]，默认是最近一次返回截图中的像素。normalized: true 时是窗口宽高的千分比整数，范围 0 到 999，基准是当前辅助功能观察或截图。左键支持单击或双击；右键与中键只支持单击。遇到 FOREGROUND_REQUIRED 时，先检查是否可用辅助功能动作在后台完成任务。如果必须前台输入，说明原因，调用 app.activate() 并重新观察。WINDOW_OBSCURED 表示另一个窗口或系统界面覆盖了目标点；不要重复相同输入，按错误提示的替代方案处理。动作后读取最新状态；把 WINDOW_CHANGED、STALE_SNAPSHOT、SCREENSHOT_REQUIRED 视为重试前必须按提示重新观察或截图。",
  "",
  "## 模拟键盘",
  "按平台可在应用级或窗口级使用。",
  "- typeText(text: string) -> ActionResult —— 在应用当前焦点处输入字面文本。逐 UTF-16 码元发送文本；代理对、多码点字符或序列可能不受支持，目标程序也可能不响应换行或其它控制字符。",
  "- paste(text: string, options?: { format?: 'text' | 'html' }) -> ActionResult —— 把文本或 HTML 写入系统剪贴板（覆盖现有内容且不恢复），并按粘贴惯例向目标窗口发送 Ctrl+V。",
  "- pressKey(key: string, modifiers?: Modifier[], options?: { useSystemInput?: boolean }) -> ActionResult —— 按下并释放一次完整按键。例如 pressKey('Tab', ['shift']) 或 pressKey('+')。键名是平台定义的字符串。键与修饰键分开传；不要拼成一个组合字符串。",
  "- sendKeyEvent(key: string, direction: 'down' | 'up', options?: { useSystemInput?: boolean }) -> ActionResult —— 发送一次 key-down 或 key-up 事件；key 接受单个键名，包括修饰键。",
  "",
  "Windows 通过 PostMessage 发送后台键盘与鼠标输入。已知限制：",
  "- 模拟键盘不支持 UWP 应用，因为 AttachThreadInput 不可用。",
  "- 由于 PostMessage 的限制，修饰键与多键组合可能不可靠。",
  "- 模拟鼠标不支持启用 EnableMouseInPointer 的 UI 框架，包括 UWP、WPF 与 WinUI；已知 Chromium 系应用可以工作。",
  "useSystemInput: true 时，moveBy 把 [dx, dy] 直接传给 SendInput。鼠标速度与加速度设置可能影响实际位移。目标窗口必须在前台。即使光标被锁，非零输入仍会报告 systemPointerMoved。已知限制：",
  "- 用户在操作中途切换焦点时，输入可能接收不到。",
  "- 启用原始输入的游戏不处理 SendInput。",
  "",
  "来自 sendKeyEvent 与 toggleMouse 的显式按下会跨程序与回合保持，直到通过同一目标显式释放。一次成功的 run_code 或 cua_run_code 之后，系统提醒会列出仍按住的键与鼠标键、它们的目标与输入模式；没有剩余时不加提醒。程序失败、收到取消、连接关闭与销毁会按派发逆序释放所属输入。DSH 停止后，下一次 CUA 操作会等待任何未完成的清理。已完成 MCP 调用之间的客户端暂停对服务端不可见，因此按住输入可能保持按下。pressKey、typeText、click 与完整 drag 会在操作内释放自己的输入。",
  "",
  "click、drag 与 pressKey 是便捷操作；sendKeyEvent、mouseMove 与 toggleMouse 是原语操作。对于复杂的动作组合，把便捷操作拆解为当前平台支持的原语序列。",
  "",
  "派发前，Windows 会检查静默间隔。如果最近有输入，它会按下方显示的间隔再次检查，并在截止时间再检查一次。",
  "",
  "- `show()` 不等待输入间隔。",
  "- `activate()` 要求 1000 毫秒内没有键盘输入，最多等待 4000 毫秒。",
  "- Windows 上的 `typeText()`、`paste()` 或 `scroll()` 调用要求 500 毫秒内没有桌面输入，最多等待 1000 毫秒。",
  "- 使用 `useSystemInput: true` 的动作要求 500 毫秒内没有桌面输入，最多等待 1000 毫秒。显式释放会跳过这项检查。",
  "",
  "应用启动使用 activate() 的策略，因为 Windows 可能把应用切到前台。",
  "USER_ACTIVE 表示 helper 已耗尽等待预算，动作未派发。尽可能继续后台工作，或在重试前等待用户。",
  "",
  "在你读取或操作某个窗口后，通知会指出该窗口监视期间内的第一次后续交互（另一个代理或外部输入）。使用之前的观察前先检查窗口。",
  "",
  "辅助功能树默认值：maxElements=2000，maxDepth=25。",
  "",
  "click 的 holdMs 上限：5000 毫秒。",
].join('\n')

/** 系统输入被禁用时的 CUA 指导段（无 useSystemInput 签名/审批段/SendInput 说明）。 */
export const CUA_SECTION_ZH_040_DISABLED = [
  "Windows：辅助功能树操作仅在窗口级可用。模拟鼠标与键盘输入也仅在窗口级可用。支持的修饰键：ctrl、alt、shift、win。control 是 ctrl 的别名。",
  "",
  "用 cua 观察与操作原生应用。始终先用 cua.getCapabilities() 确认当前平台是否提供某个 API；它报告的能力优先于这些说明里的可用性描述。所有方法都是异步的。动作只报告派发证据，不代表已完成。若 sessionLocked 为 true 或操作报告 SESSION_LOCKED，停止 UI 操作并请用户解锁桌面会话；null 或未知表示要先确认存在可用且未锁定的桌面会话。cua.getApp 会请求用户同意；如果访问被拒绝或撤销，在用户明确允许另一请求之前停止使用该应用，绝不绕过拒绝或改用其它工具来回避。没有新的观察时，绝不重放不确定的输入。",
  "",
  "Computer Use 动作有四个干扰等级：",
  "",
  "1. **等级 1 — 系统输入。** 该动作使用系统鼠标或键盘，可能打断用户自己的输入。系统输入已被用户在 Computer Use 设置中禁用，因此你无法请求它。",
  "2. **等级 2 — 前台焦点。** 激活目标应用会把焦点从用户当前窗口移走。这不会弹出审批提示。",
  "3. **等级 3 — 后台窗口恢复。** 恢复最小化窗口会改变桌面布局而不获取焦点。其它窗口仍可能遮挡它。",
  "4. **等级 4 — 无干扰。** 该动作在后台运行，不恢复窗口、不获取焦点，也不使用系统鼠标或键盘。",
  "",
  "使用能完成任务的最低干扰动作。先从后台开始。当前辅助功能树中的控件有你需要默认动作时，优先用 invoke(id) 而不是 click(id) 或坐标点击。invoke 通常不需要激活应用，也绝不移动指针。若最小化窗口必须可见，用 window.show() 在后台恢复它（等级 3）并检查其状态。只有当操作需要前台（等级 2）时才用 app.activate()；先说明焦点切换。",
  "",
  "调用 inspect(...values) 展示选定的观察结果。",
  "",
  "签名展示 await 之后的解析返回值。ActionResult = { dispatched: boolean, foregroundChanged?: boolean | null }；未采样时省略 foregroundChanged，采样不可用时为 null。JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }；数值必须有限。App 是应用对象，带只读的 app.appHandle: string（不透明）以及下方列出的 app 级方法。Window 是窗口对象，带只读的 window.windowId: string 以及下方列出的 window 级方法。窗口 ID 是提供方发出的不透明字符串；原样保留它们。",
  "",
  "CuaAppInfo = { id: string, displayName: string, identity: string | null, isRunning: boolean, pid?: number }。把 id 原样传给 cua.getApp。对共享同一 id 的条目，在可用时原样传 identity 或 String(pid)，以选择目标条目。Windows 应用 ID 是不透明的选择器。原样复制返回的 id；不要从应用名或可执行文件构造 ID。托管多个应用的可执行文件需要具体的返回 id。Windows 记录的 identity 为 null。",
  "",
  "支持的修饰键名称取决于平台与操作；见平台指导。",
  "",
  "设置与发现：",
  "- cua.getCapabilities() -> { platform: string, permissions: { accessibility: boolean, screenRecording: boolean }, appLevelAccessibility: boolean, systemInput: boolean, keyboard: ('app' | 'window')[], sessionLocked: boolean | null, methods: string[], coordinateSpace: 'screenshot-pixels', browser: false } —— 在不请求权限的情况下查看报告的 permissions、sessionLocked、methods 与 keyboard 作用域。",
  "- cua.listApps() -> CuaAppInfo[] —— 列出提供方暴露的运行中应用。Windows 聚合当前 Windows 会话中符合条件的可见顶层窗口。",
  "- cua.findApps(query: string | null) -> CuaAppInfo[] —— query 是用于可发现应用（含已停止的应用）的部分匹配搜索串。发现不会启动应用。传空字符串或 null 列出全部可发现应用，不限制匹配数。非空查询匹配过多会拒绝而不是截断。纯空白查询会被拒绝；字符串不做 trim。响应大小与操作时限仍然生效。Windows 搜索 StartApps 中列出的已安装应用。该列表可能不完整；找不到应用时询问用户其位置。绝对 .exe 路径也可直接查询。",
  "- cua.getState() -> { apps: CuaAppInfo[], browsers: [] } —— 返回 listApps() 的运行中应用列表，以及空的浏览器列表。",
  "- cua.getApp(selector: string) -> App —— 用返回的 id 或非空 identity，或在支持时用精确名称、bundle ID 或绝对路径选择应用，并返回，不读取辅助功能树、不激活窗口。如果应用未运行，会隐式调用 launch() 在后台启动它。传 listApps 或 findApps 返回的精确 id，或已存在的绝对 .exe 路径。同意后，isRunning: false 的应用会被启动。应用窗口可能在启动后几秒才出现，并可能属于不同的应用 ID。短暂等待后刷新 getWindows；需要时用 listApps 或 findApps 定位并选择所属应用，再选择其窗口。",
  "- app.getWindows() -> { windowId: string, appName: string, title: string, bounds: { x: number, y: number, width: number, height: number }, isOnScreen: boolean, onCurrentSpace: boolean | null }[] —— 用全局原生边界枚举窗口；onCurrentSpace 为 null 表示 Space 归属未知。",
  "- app.getWindow(windowId: string) -> Window —— 用 getWindows 返回的 ID 选择窗口，不读取辅助功能树。使用目标应用的 ID；窗口校验遵循平台规则。",
  "- app.launch() -> ActionResult —— 仅当任务需要新的应用实例时使用。要与 cua.getApp() 选中的应用交互，直接使用返回的 App，例如 app.getWindows()。单实例应用可能只会激活已有实例。启动的实例可能关联不同的应用 ID。",
  "- app.activate() -> ActionResult —— 请求显式前台激活；仅在需要前台访问时使用。",
  "- app.show() -> { dispatched: boolean, windowId: string | null, foregroundChanged: boolean | null } —— 显示应用窗口。用返回的 windowId 选择它。",
  "- window.show() -> { dispatched: boolean, windowId: string | null, foregroundChanged: boolean | null } —— 显示指定窗口。",
  "",
  "## 辅助功能树",
  "按平台可在应用级或窗口级使用。",
  "",
  "使用元素 id 之前先显式读取 getAccessibilityTree。选择与截图不会读取或替换当前辅助功能快照。元素 id 是最近一次成功树里的不透明字符串；对象门面在重复的应用与窗口对象之间为每个应用保留一份当前快照，新的读取会替换它，读取失败会使上一份失效。同一个字符串可能出现在不同元素上，因此不要盲目复用旧 id；元素操作不会回退到指针输入或键盘输入。",
  "- getAccessibilityTree(options?: { includeMenus?: boolean, details?: boolean, showDiff?: boolean, maxElements?: number, maxDepth?: number }) -> string —— 为单次读取设置节点数或深度。Windows 接受 maxElements 1 到 10000、maxDepth 1 到 100。省略限制时使用提供方设置；maxDepth=1 只包含窗口根节点。树被截断时，用更窄的窗口或提高相应限制。includeMenus 展开菜单内容。元素 ID 是 UI Automation RuntimeIds，格式为斜杠分隔的整数字符串，例如 \"12/345/6\"。把完整字符串原样作为 elementId 传入。每个元素列出它支持的所有模式，而不是动作名。Disabled 是观察到的状态，不是禁止尝试操作。",
  "- listActions(elementId: string) -> string[] —— 列出元素声明的动作。动作使用大小写敏感的 Pattern.Action 名称，例如 \"Invoke.Invoke\"、\"Toggle.Toggle\" 与 \"ExpandCollapse.Expand\"。每个模式有一组已知的原生 UI Automation 操作。一个模式可以暴露多个动作。直接使用已声明模式中已知的操作；需要确认暴露的操作时调用 listActions。查询方法不能通过 performAction 暴露。",
  "- getActionSchema(action: string) -> JSON Schema —— 查询某个动作的参数 schema。",
  "- invoke(elementId: string) -> ActionResult —— 调用元素的默认动作；没有默认动作时 dispatched 为 false。提供方会为知名模式选择默认动作。失败的操作不会改用另一种模式或模拟输入重试。",
  "- performAction(elementId: string, action: string, argument?: JsonValue) -> ActionResult —— 用可选的直接 JSON 参数执行一个已观察到的动作。使用精确的 Pattern.Action 名称。无参数的操作省略 argument 或传 null。单个参数直接传其 JSON 值；多个参数用原生名称作为对象传。枚举值使用其精确名称字符串。示例：await win.performAction(id, \"Value.SetValue\", \"hello\"); await win.performAction(id, \"Window.SetWindowVisualState\", \"Normal\"); await win.performAction(id, \"Transform.Resize\", { width: 800, height: 600 })。",
  "- setValue(elementId: string, value: JsonValue) -> ActionResult —— 写入控件值。",
  "- selectText(elementId: string, text: string, options?: { prefix?: string, suffix?: string, selectionType?: 'text' | 'cursor_before' | 'cursor_after' }) -> ActionResult —— 选中一处字面出现，或把光标放到它旁边，用相邻上下文消歧。",
  "",
  "## 截图",
  "截图时使用显式窗口。",
  "- getScreenshot() -> Image —— 把选中的窗口截取为存储图像，带只读的 attachmentId、path、width 与 height。把选中的截图传给 inspect(...values) 展示；从 window.windowId 读取窗口 ID。",
  "",
  "## 模拟鼠标",
  "指针输入使用显式窗口。像素位置需要有截图。归一化位置需要该窗口的 getAccessibilityTree 或截图。",
  "- mouseMove(target: string | [number, number], options?: { normalized?: boolean, moveBy?: true }) -> { dispatched: boolean, foregroundChanged?: boolean | null, hoverRoute: 'accessibility' | 'system-pointer' | 'window-message', systemPointerMoved: boolean } —— moveBy: true 时不需要截图或辅助功能树。使用带符号 32 位整数作为 [dx, dy]。正 x 向右、正 y 向下。moveBy 与 normalized 不能同时使用。hoverRoute 标识投递路径。systemPointerMoved 报告请求的指针移动，而不是最终位置。后续调用不会恢复它。在 Windows 上，窗口定向的 moveBy 使用物理像素并自动考虑目标窗口的 DPI。每次移动从客户区中心开始并钳制在边缘内。",
  "- toggleMouse(mouseButton: 'left' | 'right' | 'middle', direction: 'down' | 'up') -> ActionResult —— 在当前指针位置按住或释放指定鼠标键，不移动它。不接受坐标。传 'up' 立即释放已按住的键。",
  "- click(target: string | [number, number], options?: { mouseButton?: 'left' | 'right' | 'middle', clickCount?: 1 | 2, modifiers?: Modifier[], holdMs?: number, normalized?: boolean }) -> ActionResult —— 点击元素 id 或点，或执行左键双击；holdMs 控制每次按下的持续时间。",
  "- scroll(options: { x: number, y: number, deltaLinesX: number, deltaLinesY: number, normalized?: boolean }) -> ActionResult —— 在某个点滚动；增量是 -10 到 10 的整数且至少一个非零，正值显示上方或左侧的内容。",
  "- drag(from: [number, number], to: [number, number], options?: { mouseButton?: 'left' | 'right' | 'middle', modifiers?: Modifier[], normalized?: boolean }) -> ActionResult —— 在同一个窗口的两点之间拖动。",
  "",
  "字符串目标是元素 id；坐标目标是 [x, y]，默认是最近一次返回截图中的像素。normalized: true 时是窗口宽高的千分比整数，范围 0 到 999，基准是当前辅助功能观察或截图。左键支持单击或双击；右键与中键只支持单击。遇到 FOREGROUND_REQUIRED 时，先检查是否可用辅助功能动作在后台完成任务。如果必须前台输入，说明原因，调用 app.activate() 并重新观察。WINDOW_OBSCURED 表示另一个窗口或系统界面覆盖了目标点；不要重复相同输入，按错误提示的替代方案处理。动作后读取最新状态；把 WINDOW_CHANGED、STALE_SNAPSHOT、SCREENSHOT_REQUIRED 视为重试前必须按提示重新观察或截图。",
  "",
  "## 模拟键盘",
  "按平台可在应用级或窗口级使用。",
  "- typeText(text: string) -> ActionResult —— 在应用当前焦点处输入字面文本。逐 UTF-16 码元发送文本；代理对、多码点字符或序列可能不受支持，目标程序也可能不响应换行或其它控制字符。",
  "- paste(text: string, options?: { format?: 'text' | 'html' }) -> ActionResult —— 把文本或 HTML 写入系统剪贴板（覆盖现有内容且不恢复），并按粘贴惯例向目标窗口发送 Ctrl+V。",
  "- pressKey(key: string, modifiers?: Modifier[]) -> ActionResult —— 按下并释放一次完整按键。例如 pressKey('Tab', ['shift']) 或 pressKey('+')。键名是平台定义的字符串。键与修饰键分开传；不要拼成一个组合字符串。",
  "- sendKeyEvent(key: string, direction: 'down' | 'up') -> ActionResult —— 发送一次 key-down 或 key-up 事件；key 接受单个键名，包括修饰键。",
  "",
  "Windows 通过 PostMessage 发送后台键盘与鼠标输入。已知限制：",
  "- 模拟键盘不支持 UWP 应用，因为 AttachThreadInput 不可用。",
  "- 由于 PostMessage 的限制，修饰键与多键组合可能不可靠。",
  "- 模拟鼠标不支持启用 EnableMouseInPointer 的 UI 框架，包括 UWP、WPF 与 WinUI；已知 Chromium 系应用可以工作。",
  "",
  "来自 sendKeyEvent 与 toggleMouse 的显式按下会跨程序与回合保持，直到通过同一目标显式释放。一次成功的 run_code 或 cua_run_code 之后，系统提醒会列出仍按住的键与鼠标键、它们的目标与输入模式；没有剩余时不加提醒。程序失败、收到取消、连接关闭与销毁会按派发逆序释放所属输入。DSH 停止后，下一次 CUA 操作会等待任何未完成的清理。已完成 MCP 调用之间的客户端暂停对服务端不可见，因此按住输入可能保持按下。pressKey、typeText、click 与完整 drag 会在操作内释放自己的输入。",
  "",
  "click、drag 与 pressKey 是便捷操作；sendKeyEvent、mouseMove 与 toggleMouse 是原语操作。对于复杂的动作组合，把便捷操作拆解为当前平台支持的原语序列。",
  "",
  "派发前，Windows 会检查静默间隔。如果最近有输入，它会按下方显示的间隔再次检查，并在截止时间再检查一次。",
  "",
  "- `show()` 不等待输入间隔。",
  "- `activate()` 要求 1000 毫秒内没有键盘输入，最多等待 4000 毫秒。",
  "- Windows 上的 `typeText()`、`paste()` 或 `scroll()` 调用要求 500 毫秒内没有桌面输入，最多等待 1000 毫秒。",
  "",
  "应用启动使用 activate() 的策略，因为 Windows 可能把应用切到前台。",
  "USER_ACTIVE 表示 helper 已耗尽等待预算，动作未派发。尽可能继续后台工作，或在重试前等待用户。",
  "",
  "在你读取或操作某个窗口后，通知会指出该窗口监视期间内的第一次后续交互（另一个代理或外部输入）。使用之前的观察前先检查窗口。",
  "",
  "辅助功能树默认值：maxElements=2000，maxDepth=25。",
  "",
  "click 的 holdMs 上限：5000 毫秒。",
].join('\n')

/** 0.4.0-alpha.1 Windows CUA 两种渲染文本的整段哈希与对应中文。 */
export const CUA_SECTION_ZH_040_VARIANTS = [
  { sha256: 'de7a42bdce189ea257aa19ed487c941edd97a7031dfe427348246a5bdd96cbc8', zh: CUA_SECTION_ZH_040_ENABLED },
  { sha256: 'd9fb2f1699d1ca522cb55663d4d97f6e4993a3fa4bdd884f42986a5970722af8', zh: CUA_SECTION_ZH_040_DISABLED },
]

/** 将 0.4.0 Windows CUA 中文长文重排为 0.4.1 布局：把顶部平台规则移至「派发前，Windows 会检查静默间隔」前并加「## 平台规则」标题。 */
function reorderCuaWindowsZhFor041(zh040: string): string {
  const splitAt = zh040.indexOf('\n\n')
  const platformLine = zh040.slice(0, splitAt)
  const rest = zh040.slice(splitAt + 2)
  const anchor = '派发前，Windows 会检查静默间隔。'
  const idx = rest.indexOf(anchor)
  if (idx === -1) return zh040
  return `${rest.slice(0, idx)}## 平台规则\n\n${platformLine}\n\n${rest.slice(idx)}`
}

export const CUA_SECTION_ZH_041_ENABLED = reorderCuaWindowsZhFor041(CUA_SECTION_ZH_040_ENABLED)
export const CUA_SECTION_ZH_041_DISABLED = reorderCuaWindowsZhFor041(CUA_SECTION_ZH_040_DISABLED)

/** DSH 0.4.1-alpha.1 CUA 指导段变体表：
 * - 渐进披露默认开启（4 种短引流文案，逐字全等匹配）；
 * - 关闭渐进披露或 skill 被覆盖时回退完整长文（0.4.1 Windows 两变体 SHA-256 + 0.4.0 兼容）。 */
export const CUA_SECTION_ZH_041_VARIANTS: ReadonlyArray<{ en: string; zh: string } | { sha256: string; zh: string }> = [
  {
    en: 'Use cua to observe and operate native applications. The cua API reference and platform rules are NOT in this prompt; before using cua, you MUST call skill({ name: "computer-use" }) to load them.',
    zh: '使用 cua 观察与操作原生应用。cua 的 API 参考与平台规则不在此提示词中；使用 cua 之前，你必须先调用 skill({ name: "computer-use" }) 加载它们。',
  },
  {
    en: 'Use cua inside run_code to observe and operate native applications. The cua API reference, bridge initialization, and platform rules are NOT in this prompt; before using cua, you MUST call inspect(await tools.skill({ name: "computer-use" })) to load them.',
    zh: '在 run_code 内使用 cua 观察与操作原生应用。cua 的 API 参考、桥接初始化与平台规则不在此提示词中；使用 cua 之前，你必须先调用 inspect(await tools.skill({ name: "computer-use" })) 加载它们。',
  },
  {
    en: 'Use cua_run_code (with preinstalled global cua) to observe and operate native applications. The cua API reference and platform rules are NOT in this prompt; before calling cua_run_code, you MUST call skill({ name: "computer-use" }) to load them.',
    zh: '使用 cua_run_code（内置全局对象 cua）观察与操作原生应用。cua 的 API 参考与平台规则不在此提示词中；调用 cua_run_code 之前，你必须先调用 skill({ name: "computer-use" }) 加载它们。',
  },
  {
    en: 'Use cua_run_code (with preinstalled global cua) to observe and operate native applications. The cua API reference and platform rules are NOT in this prompt; before calling cua_run_code, you MUST call inspect(await tools.skill({ name: "computer-use" })) to load them.',
    zh: '使用 cua_run_code（内置全局对象 cua）观察与操作原生应用。cua 的 API 参考与平台规则不在此提示词中；调用 cua_run_code 之前，你必须先调用 inspect(await tools.skill({ name: "computer-use" })) 加载它们。',
  },
  { sha256: '6366197ba1ae99985910709d53c97b63b41839070d8b72a13d265700118d10fc', zh: CUA_SECTION_ZH_041_ENABLED },
  { sha256: '29d374647382ccf7f1bbd9318a92c2d12c8a4846d9ccf9fed806ed102500d5a7', zh: CUA_SECTION_ZH_041_DISABLED },
  ...CUA_SECTION_ZH_040_VARIANTS,
]
