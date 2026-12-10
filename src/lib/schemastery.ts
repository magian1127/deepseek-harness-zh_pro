// schemastery 加载（静态 Config 需要 schema）。
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { localProfileDir, warn } from './util.js'

// DSH 0.1.7-rc 的组合批次经模块 hooks 管线并行动态 import 官方插件的 ESM；
// 同步 require(esm)（包括 schemastery CJS 入口内部的 require）会撞 Node 的
// 「not yet fully loaded」：管线被当前同步栈阻塞，重试永远等不到加载完成。
// 因此用 require.resolve 系只做解析（不求值、无竞态），并优先取 exports 的
// import 条目做异步 import：整条依赖链（schemastery → cosmokit）都排进同
// 一条管线串行交付，天然无竞态；顶层 await 保证 Config 构造前实例已就绪。
function profileEntryPath(requireFromProfile: NodeRequire, name: string): string {
  const requireEntry: string = requireFromProfile.resolve(name)
  try {
    const manifestPath: string = requireFromProfile.resolve(`${name}/package.json`)
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      exports?: Record<string, unknown>
      main?: unknown
    }
    const selfExport: unknown = manifest?.exports?.['.']
    const entry = typeof selfExport === 'string'
      ? selfExport
      : typeof selfExport === 'object' && selfExport !== null
        ? (selfExport as { import?: unknown; default?: unknown }).import ?? (selfExport as { default?: unknown }).default
        : undefined
    if (typeof entry === 'string') return resolve(dirname(manifestPath), entry)
    if (typeof manifest?.main === 'string') return resolve(dirname(manifestPath), manifest.main)
  } catch {
    // exports 不可读时退回 require 条目。
  }
  return requireEntry
}

let schemasteryCache: unknown

/**
 * 解析起点：先 profile 自己（插件通常把依赖装在 profile 里，pnpm 的 hoisted
 * 布局会把 peer 依赖提到根），再本进程的启动入口（全局安装的 dsh 或源码检出的
 * `apps/cli` 自带 schemastery；profile 未必把它 hoist 过来）。
 *
 * 2026-12 实测：`profiles/<name>/node_modules` 里没有 `@deepseek-ai/schemastery`
 * 时，只从 profile 解析会一路抛 MODULE_NOT_FOUND，`Config` 变成 undefined，
 * configForms 随之不再提供 `dsh-zh` 命名空间 —— 设置页的主机字段全部退回默认值
 * 且不可写，而主机侧行为仍按行 config 正常生效（值来自 profile patch）。
 */
function schemaAnchors(): string[] {
  const anchors: string[] = [join(localProfileDir(), 'package.json')]
  const entry = process.argv[1]
  if (typeof entry === 'string' && entry !== '') anchors.push(entry)
  return anchors
}

/**
 * 依次用每个起点解析包的入口文件，返回第一个命中。
 * 单个起点解析失败只说明那个上下文里没有这个包，换下一个继续；
 * 全部失败才返回 null。
 *
 * @param anchors 解析起点（文件路径，`createRequire` 以此为基准）。
 * @param name 要解析的包名。
 * @returns 入口文件路径，或 null。
 */
function resolveAnchorEntry(anchors: readonly string[], name: string): string | null {
  for (const anchor of anchors) {
    try {
      return profileEntryPath(createRequire(anchor), name)
    } catch {
      continue
    }
  }
  return null
}

try {
  const found = resolveAnchorEntry(schemaAnchors(), '@deepseek-ai/schemastery')
  if (found === null) throw new Error('profile 与 DSH 启动入口都解析不到 @deepseek-ai/schemastery')
  const entry = found
  const mod = (await import(pathToFileURL(entry).href)) as { default?: unknown } | null | undefined
  schemasteryCache = mod !== null && mod !== undefined && mod.default !== undefined ? mod.default : mod
} catch (error) {
  schemasteryCache = null
  warn(`加载 schemastery 失败，中文优先提示功能不可用: ${error instanceof Error ? error.message : String(error)}`)
}

/**
 * 静态 Config 用的 schemastery 实例。先按 profile 的模块解析上下文加载，
 * 失败再按 DSH 启动入口的上下文加载（与宿主同一来源）；都失败时为 null
 * （降级为无 schema，Config 导出 undefined）。
 */
export function loadSchemastery() {
  return schemasteryCache
}

export { resolveAnchorEntry, schemaAnchors }
