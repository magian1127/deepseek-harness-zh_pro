// 增强设置状态（localStorage 持久化，键名稳定）。
// chatWidthEnabled/chatWidth 已随「对话宽度」功能移除（DSH 0.1.2 上游原生支持
// 宽度调节）；statsFull 已随「统计全显示」功能移除（统计行恢复上游默认单行
// 省略号样式）；localStorage 里残留的旧字段读取时被忽略。
// 服务监控相关：serviceMonitorEnabled 总开关（**默认关**：进程归属/定位能力
// 按平台尽力而为，非所有环境都可用，用户显式开启才工作）、
// serviceMonitorPanelEnabled 左栏常驻面板开关（默认开）、
// serviceMonitorTabEnabled 右栏 tab 开关（默认开）——两个子开关仅在总开关
// 开启时生效、serviceMonitorIntervalSec 面板
// 刷新间隔（秒）、serviceMonitorTargets 自定义监控项（{ name, host, port }，
// 常驻面板显示在线/离线）、serviceMonitorPanelCollapsed 左栏面板收起态
// （默认展开；收起后只露最新一条监控）、serviceMonitorSettingsOpen 设置页
// 分组折叠态。
const SETTINGS_KEY = 'deepseek-harness-zh_pro:enhancements'
const SETTINGS_NS = 'dsh-zh-settings'
const SETTINGS_DEFAULTS = { zhComplete: true, thinkingAuto: true, thinkMaxLines: 20, thinkMaxLinesFrom: 'latest', thinkMode: 'button', deleteSessionEnabled: true, batchOpsEnabled: true, archiveViewEnabled: true, searchToggleEnabled: true, styleSettingsOpen: false, listSettingsOpen: false, searchSettingsOpen: false, serviceMonitorEnabled: false, serviceMonitorPanelEnabled: true, serviceMonitorTabEnabled: true, serviceMonitorIntervalSec: 10, serviceMonitorTargets: [], serviceMonitorPanelCollapsed: false, serviceMonitorSettingsOpen: false, pluginSyncSettingsOpen: false }
// 自定义监控项归一化：结构合法的 { name, host, port } 才保留（防手改 localStorage 注入脏数据）。
function normalizeServiceTargets(value) {
  if (!Array.isArray(value)) return []
  const result = []
  for (let i = 0; i < value.length && result.length < 100; i += 1) {
    const item = value[i]
    if (item === null || typeof item !== 'object') continue
    const name = typeof item.name === 'string' ? item.name.slice(0, 60) : ''
    const host = typeof item.host === 'string' ? item.host.trim().slice(0, 100) : ''
    const port = typeof item.port === 'number' ? Math.round(item.port) : 0
    if (host === '' || port < 1 || port > 65535) continue
    result.push({ name: name, host: host, port: port })
  }
  return result
}
let settingsSnapshot = (function () {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(SETTINGS_KEY)
    if (raw !== null) {
      const parsed = JSON.parse(raw)
      return {
        zhComplete: parsed.zhComplete !== false,
        thinkingAuto: parsed.thinkingAuto !== false,
        thinkMaxLines: typeof parsed.thinkMaxLines === 'number' ? Math.max(0, Math.min(200, Math.round(parsed.thinkMaxLines))) : SETTINGS_DEFAULTS.thinkMaxLines,
        thinkMaxLinesFrom: parsed.thinkMaxLinesFrom === 'earliest' ? 'earliest' : SETTINGS_DEFAULTS.thinkMaxLinesFrom,
        thinkMode: parsed.thinkMode === 'scroll' ? 'scroll' : SETTINGS_DEFAULTS.thinkMode,
        deleteSessionEnabled: parsed.deleteSessionEnabled !== false,
        batchOpsEnabled: parsed.batchOpsEnabled !== false,
        archiveViewEnabled: parsed.archiveViewEnabled !== false,
        // 「智能搜索」按钮总开关：默认开；关闭后按钮完全不渲染，主机侧也不装相关逻辑。
        searchToggleEnabled: parsed.searchToggleEnabled !== false,
        styleSettingsOpen: parsed.styleSettingsOpen === true,
        listSettingsOpen: parsed.listSettingsOpen === true,
        searchSettingsOpen: parsed.searchSettingsOpen === true,
        serviceMonitorEnabled: parsed.serviceMonitorEnabled === true,
        serviceMonitorPanelEnabled: parsed.serviceMonitorPanelEnabled !== false,
        serviceMonitorTabEnabled: parsed.serviceMonitorTabEnabled !== false,
        serviceMonitorIntervalSec: typeof parsed.serviceMonitorIntervalSec === 'number' ? Math.max(2, Math.min(300, Math.round(parsed.serviceMonitorIntervalSec))) : SETTINGS_DEFAULTS.serviceMonitorIntervalSec,
        serviceMonitorTargets: normalizeServiceTargets(parsed.serviceMonitorTargets),
        serviceMonitorPanelCollapsed: parsed.serviceMonitorPanelCollapsed === true,
        serviceMonitorSettingsOpen: parsed.serviceMonitorSettingsOpen === true,
        pluginSyncSettingsOpen: parsed.pluginSyncSettingsOpen === true,
      }
    }
  } catch { /* 解析失败时使用默认值 */ }
  return Object.assign({}, SETTINGS_DEFAULTS, { serviceMonitorTargets: [] })
})()
const settingsListeners = []
const settingsStore = {
  getSnapshot: function () { return settingsSnapshot },
  subscribe: function (listener) {
    settingsListeners.push(listener)
    return function () {
      const i = settingsListeners.indexOf(listener)
      if (i !== -1) settingsListeners.splice(i, 1)
    }
  },
  set: function (field, value) {
    settingsStore.setMany({ [field]: value })
  },
  // 批量写入：设置页「保存」一次提交所有草稿改动，只写一次 localStorage、
  // 只通知一次订阅者（逐键 set 会让每个监听者跑 N 次，正是逐项立即生效的卡顿来源）。
  setMany: function (patch) {
    const values = patch !== null && typeof patch === 'object' ? patch : {}
    const keys = Object.keys(values)
    if (keys.length === 0) return
    const next = Object.assign({}, settingsSnapshot)
    for (const key of keys) next[key] = values[key]
    settingsSnapshot = next
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(SETTINGS_KEY, JSON.stringify(settingsSnapshot))
    } catch { /* 存储不可用时仍保持内存态 */ }
    for (const listener of settingsListeners.slice()) listener()
  },
}
