// 热挂载/卸载：监听 profile manifest，对新增/移除的插件做运行时挂载管理。
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { HOT_DIR } from './constants.js'
import { log, manifestPath, slug, warn } from './util.js'
import type { HostContext, LoaderEntryLike, PackageSnapshot, PluginHandleLike } from './types.js'

let hotSequence = 0
let hotTreeClass
const shimNames = new Set()
const handles = new Map<string, PluginHandleLike>()
// 本插件为每个包生成的 Loader 行 id（`zh-` 前缀）。退让仲裁与收紧后的移除都
// 只按这些 id 动手，绝不按包名扫全 Loader —— DSH 自己的 bundle loader 会用
// 原始行 id 挂同一批行，按名字删除等于越权拆掉宿主的条目。
const mountIds = new Map<string, Set<string>>()
// 让位仲裁去重：同一个包的多次延时检查不并发执行。
const arbitrating = new Set<string>()
const arbitrationTimers = new Set<ReturnType<typeof setTimeout>>()

/** 本插件生成的热挂载行 id 前缀：与宿主自己的 bundle 行 id 区分开。 */
const HOT_ROW_ID_PREFIX = 'zh-'
/**
 * 让位仲裁的检查时刻（毫秒）。DSH 的 HMR 收到 manifest 变化后要先比对
 * profile 里全部模块再重新组合，大 profile 上常见 1–3s，因此分两次复查：
 * 早的一次吃掉常见窗口，晚的一次兜住慢组合。
 */
const HOT_ARBITRATION_DELAYS_MS: readonly number[] = [1500, 4000]

function cleanHotDir(dir) {
  const hot = join(dir, HOT_DIR)
  try {
    for (const entry of readdirSync(hot)) {
      if (/^hot-\d+\.yml$/.test(entry)) rmSync(join(hot, entry), { force: true })
    }
  } catch {
    // 目录不存在，无需清理
  }
}

/**
 * 解析单个插件的 bundle patch 行。只接受纯 `id`/`name` insert 行；
 * 复杂 patch（config、disable、表达式）返回 null，交由重启激活。
 */
function parseSimplePatch(patchText: string): Array<{ id: string; name: string }> | null {
  const rows: Array<{ id: string; name: string }> = []
  let pending: string | null = null
  for (const raw of patchText.split('\n')) {
    const line = raw.replace(/#.*$/, '').trimEnd()
    if (line.trim() === '') continue
    if (/^-\s+insert:\s*$/.test(line)) continue
    const id = /^\s+-\s+id:\s*(\S+)\s*$/.exec(line)
    if (id !== null) {
      if (pending !== null) return null
      pending = id[1]
      continue
    }
    const rowName = /^\s+name:\s*['"]?([^'"\s]+)['"]?\s*$/.exec(line)
    if (rowName !== null && pending !== null) {
      rows.push({ id: pending, name: rowName[1] })
      pending = null
      continue
    }
    return null
  }
  if (pending !== null || rows.length === 0) return null
  return rows
}

/**
 * 加载 Include 子类（运行时热挂载用）。Include 随 DSH 发布在 profile
 * node_modules 里，通过 profile 的 require 上下文解析，避免对它的显式依赖。
 */
async function loadHotTree(profileDir: string): Promise<any> {
  if (hotTreeClass !== undefined) return hotTreeClass
  try {
    const requireFromProfile = createRequire(join(profileDir, 'package.json'))
    const specifier = requireFromProfile.resolve('@deepseek-ai/cordis-plugin-include')
    const mod = await import(pathToFileURL(specifier).href)
    const Include = mod.Include
    if (Include === undefined) throw new Error('no Include export')
    class ZhHotTree extends Include {
      /** 运行时挂载列表只活在内存；持久层由 profile 自己的 patch/bundles 负责。 */
      write() {}
      import(rowName, getOuterStack) {
        if (shimNames.has(rowName)) return { name: rowName, apply: () => {} }
        return super.import(rowName, getOuterStack)
      }
    }
    hotTreeClass = ZhHotTree
  } catch (error) {
    warn(`热挂载能力不可用，将退回重启激活: ${error instanceof Error ? error.message : String(error)}`)
    hotTreeClass = null
  }
  return hotTreeClass
}

function readSnapshot(): PackageSnapshot | null {
  const path = manifestPath()
  if (!existsSync(path)) return null
  try {
    const manifest = JSON.parse(readFileSync(path, 'utf8'))
    const deps = new Set(Object.keys(manifest.dependencies ?? {}))
    return { deps, bundles: new Set<string>(manifest.dsh?.profile?.bundles ?? []) }
  } catch (error) {
    warn(`读取 profile manifest 失败，等待下次文件变化后重试: ${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}

function snapshotNames(snapshot: PackageSnapshot): Set<string> {
  return new Set([...snapshot.deps, ...snapshot.bundles])
}

/**
 * 只从 `dsh.profile.bundles` 移除的包（官方「关闭插件」的写法：保留 dependency，
 * 只改 bundle 选择）。这类变化不会出现在 {@link snapshotNames} 的差集里 ——
 * dependencies 仍有该包 —— 但调用方必须据此撤销自己挂过的条目，否则会留下
 * 「DSH 已经卸载、本插件的临时条目还在跑」的僵尸插件。
 *
 * @param before 变化前的快照。
 * @param after 变化后的快照。
 * @returns 从 bundles 移除的包名，按 before 的顺序。
 */
function bundleRemovals(before: PackageSnapshot, after: PackageSnapshot): string[] {
  return [...before.bundles].filter((name) => !after.bundles.has(name))
}

function liveEntryNames(ctx: HostContext): Set<string> {
  const names = new Set<string>()
  try {
    for (const entry of ctx.loader.entries()) {
      if (typeof entry.options?.name === 'string') names.add(entry.options.name)
    }
  } catch {
    // loader 在卸载过程中可能已不可用
  }
  return names
}

function liveEntryIds(ctx: HostContext): Set<string> {
  const ids = new Set<string>()
  try {
    for (const entry of ctx.loader.entries()) {
      const id = entry.options?.id
      if (typeof id === 'string') ids.add(id)
    }
  } catch {
    // loader 在卸载过程中可能已不可用
  }
  return ids
}

/**
 * 找出「同一包名、但不是本插件挂的」Loader 条目。
 *
 * 只有 DSH 自己的 bundle loader 会挂出这种条目。两者并存时 client-modules
 * 会以「同包多源」拒绝整张客户端表（`package X resolves from multiple active
 * Loader sources`），随后 prompt section / tool / HTTP 路由 / 侧栏 tab 全部
 * 报 already registered —— 所以本插件必须让位，而不是继续抢跑。
 *
 * @param entries Loader 条目快照（测试可直接传数组）。
 * @param packageName 要检查的包名（= Loader 行的 name）。
 * @param ownIds 本插件为这个包生成的行 id。
 * @returns 竞争者条目 id（`(unnamed)` 表示没有 id 的条目）。
 */
function findRivalEntries(
  entries: Iterable<LoaderEntryLike>,
  packageName: string,
  ownIds: ReadonlySet<string>,
): string[] {
  const rivals: string[] = []
  for (const entry of entries) {
    if (entry.options?.name !== packageName) continue
    const id = entry.options?.id
    if (typeof id === 'string' && ownIds.has(id)) continue
    rivals.push(typeof id === 'string' ? id : '(unnamed)')
  }
  return rivals
}

async function disposeLiveEntries(ctx: HostContext, packageName: string): Promise<void> {
  try {
    for (const entry of [...ctx.loader.entries()]) {
      if (entry.options?.name !== packageName) continue
      const id = entry.options?.id
      if (typeof id === 'string') {
        try {
          await ctx.loader.remove(id)
          continue
        } catch {
          // 条目可能已被其它路径移除，继续走 fiber 兜底
        }
      }
      try {
        await entry.fiber?.dispose?.()
      } catch {
        // 已释放或正在释放，忽略
      }
    }
  } catch {
    // loader 不可用，忽略
  }
}

/** 按行 id 精确移除本插件挂过的条目（不碰同名的宿主条目）。 */
async function disposeEntriesByIds(ctx: HostContext, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return
  const wanted = new Set(ids)
  try {
    for (const entry of [...ctx.loader.entries()]) {
      const id = entry.options?.id
      if (typeof id !== 'string' || !wanted.has(id)) continue
      try {
        await ctx.loader.remove(id)
        continue
      } catch {
        // 同上：条目可能已被移除，继续走 fiber 兜底
      }
      try {
        await entry.fiber?.dispose?.()
      } catch {
        // 已释放或正在释放，忽略
      }
    }
  } catch {
    // loader 不可用，忽略
  }
}

async function hotMount(ctx: HostContext, profileDir: string, packageName: string): Promise<boolean> {
  if (handles.has(packageName)) {
    // 条目可能已被外部拔掉（宿主重组、手动卸载）：旧 handle 失效时重新挂一次，
    // 否则这个包会一直停在「以为活着」的假状态，卸载分支也不会再清理它。
    const own = mountIds.get(packageName)
    const live = liveEntryIds(ctx)
    let alive = false
    if (own !== undefined) for (const id of own) if (live.has(id)) { alive = true; break }
    if (alive) return true
    handles.delete(packageName)
    mountIds.delete(packageName)
  }
  const packageDir = join(profileDir, 'node_modules', packageName)
  let manifest
  try {
    manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
  } catch {
    return false
  }
  const dsh = manifest.dsh
  if (dsh === undefined || (dsh.client === undefined && dsh.bundle === undefined)) return false

  let rows
  if (dsh.bundle?.patch !== undefined) {
    try {
      rows = parseSimplePatch(readFileSync(join(packageDir, dsh.bundle.patch), 'utf8'))
    } catch {
      return false
    }
    if (rows === null) {
      warn(`${packageName} 的 bundle patch 含复杂结构，无法热挂载（需重启一次）`)
      return false
    }
  } else {
    // 纯客户端插件（dsh.client 无 dsh.bundle）：用一个 shim host 条目让
    // client-modules 正常提供 /plugins/<name>/client.js。
    shimNames.add(packageName)
    rows = [{ id: `client-${slug(packageName)}`, name: packageName }]
  }

  // 行 id 判据：bundle 的 patch 插入的行若已经在 Loader 里，说明 DSH 自己
  // 加载过这个 bundle —— 再挂一份就是第二个 Loader source（见 issue #17）。
  // 比 name 判据更准：name 可能被别名/相对 specifier 改写，而 DSH 用的是
  // patch 里写的原始 id。
  const liveIds = liveEntryIds(ctx)
  const clashing = rows.filter((row) => liveIds.has(row.id)).map((row) => row.id)
  if (clashing.length > 0) {
    log(`跳过热挂载 ${packageName}：Loader 已有同名行 ${clashing.join(', ')}（由 DSH 自身加载）`)
    return false
  }
  const rowIds = rows.map((row) => `${HOT_ROW_ID_PREFIX}${row.id}`)
  const duplicate = rowIds.filter((id) => liveIds.has(id))
  if (duplicate.length > 0) {
    warn(`跳过热挂载 ${packageName}：Loader 已有本插件的行 ${duplicate.join(', ')}`)
    return false
  }

  // 冲突判定通过后才解析 Include：跳过时不做任何 import 尝试，也不打印
  // 「热挂载能力不可用」这类与本次跳过无关的告警。
  const HotTree = await loadHotTree(profileDir)
  if (HotTree === null) return false

  try {
    const dir = join(profileDir, HOT_DIR)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    hotSequence += 1
    const file = join(dir, `hot-${String(hotSequence)}.yml`)
    const yml = rows.map((row) => `- id: '${HOT_ROW_ID_PREFIX}${row.id}'\n  name: '${row.name}'\n`).join('')
    writeFileSync(file, yml)
    const mountPlugin = typeof ctx.use === 'function' ? ctx.use : ctx.plugin
    if (typeof mountPlugin !== 'function') {
      throw new Error('ctx.use/ctx.plugin 不可用')
    }
    const handle = mountPlugin.call(ctx, HotTree, { path: pathToFileURL(file).href })
    try {
      await handle.await()
    } catch (error) {
      try {
        await handle.dispose()
      } catch {
        // 已 settled 或正在释放，忽略清理异常。
      }
      throw error
    }
    handles.set(packageName, handle)
    mountIds.set(packageName, new Set(rowIds))
    log(`热挂载: ${packageName}`)
    return true
  } catch (error) {
    warn(`热挂载 ${packageName} 失败，需重启一次: ${error instanceof Error ? error.message : String(error)}`)
    return false
  }
}

async function hotUnmount(packageName: string): Promise<boolean> {
  const handle = handles.get(packageName)
  if (handle === undefined) return false
  handles.delete(packageName)
  mountIds.delete(packageName)
  shimNames.delete(packageName)
  try {
    await handle.dispose()
    log(`热卸载: ${packageName}`)
    return true
  } catch (error) {
    warn(`热卸载 ${packageName} 失败: ${error instanceof Error ? error.message : String(error)}`)
    return false
  }
}

/** 本插件为某个包生成的行 id；没挂过返回 undefined。 */
function hotMountIds(packageName: string): ReadonlySet<string> | undefined {
  return mountIds.get(packageName)
}

/**
 * 让位仲裁：本插件为 `packageName` 挂的条目若与 DSH 自己加载的同名条目并存，
 * 撤销本插件那一份，让宿主成为唯一来源。
 *
 * 保留热挂载而不是「一律不挂」：没有 HMR（或 HMR 组合失败）的 profile 里，
 * 本插件仍是新装插件唯一的免重启通道；有 HMR 时则在这里自动让位。
 *
 * @returns 是否发生了让位（撤销）。
 */
async function arbitrateHotMount(ctx: HostContext, packageName: string): Promise<boolean> {
  const ownIds = mountIds.get(packageName)
  if (ownIds === undefined) return false
  if (arbitrating.has(packageName)) return false
  arbitrating.add(packageName)
  try {
    let rivals: string[] = []
    try {
      rivals = findRivalEntries(ctx.loader.entries(), packageName, ownIds)
    } catch {
      return false
    }
    if (rivals.length === 0) return false
    warn(`热挂载让位: ${packageName} 已由 DSH 自身加载（${rivals.join(', ')}），撤销本插件的临时条目`)
    return await hotUnmount(packageName)
  } finally {
    arbitrating.delete(packageName)
  }
}

/** 排一个包的延时让位检查（两次：常见 HMR 窗口 + 慢组合兜底）。 */
function scheduleHotMountArbitration(ctx: HostContext, packageName: string): void {
  for (const delay of HOT_ARBITRATION_DELAYS_MS) {
    const timer = setTimeout(() => {
      arbitrationTimers.delete(timer)
      void arbitrateHotMount(ctx, packageName)
    }, delay)
    arbitrationTimers.add(timer)
  }
}

/** 本插件卸载时清掉所有待跑的让位检查。 */
function cancelHotMountArbitration(): void {
  for (const timer of arbitrationTimers) clearTimeout(timer)
  arbitrationTimers.clear()
}

export {
  arbitrateHotMount, bundleRemovals, cancelHotMountArbitration, cleanHotDir,
  disposeEntriesByIds, disposeLiveEntries, findRivalEntries, hotMount, hotMountIds,
  hotUnmount, liveEntryNames, loadHotTree, readSnapshot, scheduleHotMountArbitration,
  snapshotNames,
}
