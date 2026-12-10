/**
 * 热挂载/让位回归（issue #17：热挂载与 DSH bundle loader 双挂同一包）。
 *
 * 守住的契约：
 * 1. 冲突判据：bundle patch 插入的行若已在 Loader 里（DSH 自己挂的），
 *    本插件必须跳过，绝不再挂第二份；跳过时不做任何 import 尝试，也不生成
 *    `.dsh-zh-hot/hot-*.yml`。
 * 2. 让位判据：`findRivalEntries` 只把「同 name、且 id 不是本插件 `zh-` 前缀」
 *    的条目录为竞争者 —— 宿主自己那一条、而不是我们自己那条。
 * 3. 移除方向：`disposeEntriesByIds` 按行 id 精确移除，绝不按包名扫全 Loader
 *    （按名字删会把 DSH 自己加载的 bundle 行一起拆掉）。
 *
 * 不覆盖：真实 Cordis Include 挂载与延时仲裁的实际触发（需要长跑进程），
 * 验收见 docs/development.md 的运行时验证说明。
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  arbitrateHotMount,
  bundleRemovals,
  disposeEntriesByIds,
  findRivalEntries,
  hotMount,
  hotMountIds,
  liveEntryNames,
} from './lib/hot-mount.js'
import { resolveAnchorEntry } from './lib/schemastery.js'

let checks = 0
const roots: string[] = []

function check(actual: unknown, expected: unknown, label: string): void {
  assert.deepEqual(actual, expected, label)
  checks += 1
}

function tempProfile(label: string): string {
  const root = mkdtempSync(join(tmpdir(), `dsh-zh-hotmount-${label}-`))
  roots.push(root)
  return root
}

/** 造一个 profile 下的插件包：package.json + bundle patch。 */
function writePackage(
  profileDir: string,
  packageName: string,
  manifest: Record<string, unknown>,
  patch?: string,
): void {
  const dir = join(profileDir, 'node_modules', packageName)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: packageName, ...manifest }, null, 2))
  if (patch !== undefined) writeFileSync(join(dir, 'cordis.patch.yml'), patch)
}

function fakeCtx(entries: Array<{ options?: { id?: string; name?: string } }>) {
  const removed: string[] = []
  const ctx = {
    loader: {
      entries: () => entries,
      remove: async (id: string) => { removed.push(id) },
      create: async () => undefined,
    },
    get: () => undefined,
    effect: () => undefined,
    on: () => undefined,
    plugin: () => { throw new Error('冲突判定通过前不应调用 ctx.plugin') },
  }
  return { ctx, removed }
}

async function run(): Promise<void> {
  // ---- 1) 竞争者判定：只认「同 name、非本插件行 id」 ----
  const entry = (id: string | undefined, name: string) => ({ options: { id, name } })
  check(findRivalEntries([entry('zh-sample-plugin', 'sample-plugin')], 'sample-plugin', new Set(['zh-sample-plugin'])), [], '只认本插件自己的行')
  check(
    findRivalEntries([entry('zh-sample-plugin', 'sample-plugin'), entry('sample-plugin', 'sample-plugin')], 'sample-plugin', new Set(['zh-sample-plugin'])),
    ['sample-plugin'],
    '宿主同包行是竞争者（正是 issue #17 的双源形态）',
  )
  check(findRivalEntries([entry('other', 'other-pkg')], 'sample-plugin', new Set()), [], '别的包名不算竞争者')
  check(findRivalEntries([entry(undefined, 'sample-plugin')], 'sample-plugin', new Set()), ['(unnamed)'], '没有 id 的条目也算竞争者')
  check(findRivalEntries([], 'sample-plugin', new Set()), [], '空 Loader 没有竞争者')

  // ---- 1b) 禁用 bundle：只从 bundles 移除、dependencies 保留，快照差集为空，必须单列 ----
  check(
    bundleRemovals(
      { deps: new Set(['keep', 'closed']), bundles: new Set(['keep', 'closed']) },
      { deps: new Set(['keep', 'closed']), bundles: new Set(['keep']) },
    ),
    ['closed'],
    '禁用 bundle（保留 dependency）也要算撤销目标',
  )
  check(
    bundleRemovals(
      { deps: new Set(['keep']), bundles: new Set(['keep']) },
      { deps: new Set(['keep']), bundles: new Set(['keep']) },
    ),
    [],
    'bundles 不变时没有撤销目标',
  )
  check(
    bundleRemovals(
      { deps: new Set(['gone']), bundles: new Set(['gone']) },
      { deps: new Set(['gone']), bundles: new Set() },
    ),
    ['gone'],
    'bundles 与 deps 同时移除时两个判据都命中，由调用方去重',
  )

  // ---- 2) 冲突判据：Loader 已有同名行时跳过，且不产生任何热挂载副作用 ----
  const conflictRoot = tempProfile('conflict')
  writePackage(
    conflictRoot,
    'sample-plugin',
    { dsh: { bundle: { patch: './cordis.patch.yml' }, client: { platform: 'web', immediately: true } } },
    "- insert:\n    - id: sample-plugin\n      name: 'sample-plugin'\n",
  )
  const host = fakeCtx([{ options: { id: 'sample-plugin', name: 'sample-plugin' } }])
  check(host.removed, [], '冲突场景从移除动作开始')
  check(
    await hotMount(host.ctx, conflictRoot, 'sample-plugin'),
    false,
    'Loader 已有同名行（DSH 自己加载）时跳过热挂载',
  )
  const hotDir = join(conflictRoot, '.dsh-zh-hot')
  check(existsSync(hotDir) ? readdirSync(hotDir) : [], [], '跳过时不写 .dsh-zh-hot/hot-*.yml')
  check(hotMountIds('sample-plugin'), undefined, '跳过后不记挂载账')
  check([...liveEntryNames(host.ctx)], ['sample-plugin'], '已在线名单来自 Loader 条目 name')

  // ---- 3) 无冲突但缺 Include：降级为需重启，不抛错、不残留账目 ----
  const lonelyRoot = tempProfile('lonely')
  writePackage(
    lonelyRoot,
    'lonely-plugin',
    { dsh: { bundle: { patch: './cordis.patch.yml' }, client: { platform: 'web' } } },
    "- insert:\n    - id: lonely\n      name: 'lonely-plugin'\n",
  )
  const empty = fakeCtx([])
  check(
    await hotMount(empty.ctx, lonelyRoot, 'lonely-plugin'),
    false,
    'profile 里没有 cordis-plugin-include 时退化为需重启（返回 false）',
  )
  check(hotMountIds('lonely-plugin'), undefined, '降级路径不记挂载账')
  check(existsSync(join(lonelyRoot, '.dsh-zh-hot')) ? readdirSync(join(lonelyRoot, '.dsh-zh-hot')) : [], [], '降级路径不生成 hot yml')

  // ---- 4) 移除方向：按行 id 精确移除，不碰宿主同包行 ----
  const scope = fakeCtx([
    { options: { id: 'zh-sample-plugin', name: 'sample-plugin' } },
    { options: { id: 'sample-plugin', name: 'sample-plugin' } },
    { options: { id: 'zh-other', name: 'other-plugin' } },
  ])
  await disposeEntriesByIds(scope.ctx, ['zh-sample-plugin'])
  check(scope.removed, ['zh-sample-plugin'], '只移除本插件为 sample-plugin 生成的行，保留宿主那一行与其它包')

  // ---- 5) 仲裁空路径：没挂过的包不动作 ----
  check(await arbitrateHotMount(scope.ctx, 'never-mounted'), false, '未挂载过的包不触发让位')

  // ---- 6) schemastery 解析回退：profile 里没有时退到 DSH 启动入口 ----
  const emptyRoot = tempProfile('anchor-empty')
  writeFileSync(join(emptyRoot, 'package.json'), JSON.stringify({ name: 'anchor-empty', private: true }))
  const hostRoot = tempProfile('anchor-host')
  const schemaDir = join(hostRoot, 'node_modules', '@deepseek-ai', 'schemastery')
  mkdirSync(join(schemaDir, 'lib'), { recursive: true })
  writeFileSync(join(schemaDir, 'package.json'), JSON.stringify({
    name: '@deepseek-ai/schemastery',
    exports: {
      '.': { import: './lib/index.mjs', require: './lib/index.cjs' },
      './package.json': './package.json',
    },
  }))
  writeFileSync(join(schemaDir, 'lib', 'index.mjs'), 'export default {}\n')
  writeFileSync(join(schemaDir, 'lib', 'index.cjs'), 'module.exports = {}\n')
  check(
    resolveAnchorEntry(
      [join(emptyRoot, 'package.json'), join(hostRoot, 'package.json')],
      '@deepseek-ai/schemastery',
    ),
    join(schemaDir, 'lib', 'index.mjs'),
    '前一个解析起点没有该包时退到下一个（profile 缺 schemastery、DSH 启动入口有）',
  )
  check(
    resolveAnchorEntry([join(emptyRoot, 'package.json')], '@deepseek-ai/schemastery'),
    null,
    '所有解析起点都没有该包时返回 null（Config 降级为 undefined）',
  )

  console.log(`OK: 热挂载/让位回归 ${checks} 项通过`)
}

void run().finally(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})
