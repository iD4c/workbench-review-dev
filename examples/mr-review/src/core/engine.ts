import type {
  CheckState,
  CompareMode,
  Cursor,
  Filters,
  Frame,
  Point,
  Review,
  Scene,
  Value,
  Verdict,
} from './types'

export const verdicts = {
  regressed: { label: '新增偏差', tone: 'red', short: '退' },
  open: { label: '仍有偏差', tone: 'orange', short: '差' },
  missing: { label: '缺少记录', tone: 'muted', short: '缺' },
  changed: { label: '变化待定', tone: 'violet', short: '变' },
  fixed: { label: '本次修复', tone: 'teal', short: '修' },
  same: { label: '保持符合', tone: 'green', short: '稳' },
  observe: { label: '仅观察', tone: 'blue', short: '录' },
} as const
export const verdictOrder = Object.keys(verdicts) as Verdict[]
export const checkLabels = { pass: '符合预期', fail: '偏离预期', unknown: '缺少记录', observe: '仅观察' } as const
/** 反向对照沿用同一数学判断，标签单独说明显示方向。 */
export const relativeLabels = {
  regressed: '仅右侧偏差',
  open: '两侧偏差',
  missing: '缺少记录',
  changed: '变化待定',
  fixed: '仅右侧符合',
  same: '两侧符合',
  observe: '仅观察',
} as const
/** 复核状态统一以报告提供的原始版本顺序统计。 */
export function isPrimary(r: Review, c: Cursor) {
  return r.versions[0]!.id === c.left && r.versions[1]!.id === c.right
}
/** 上游版本与候选修订对比时，避免将反向差异误解为原始 MR 回归。 */
export function directional(r: Review, c: Cursor, v: Verdict) {
  return isPrimary(r, c) ? verdicts[v].label : relativeLabels[v]
}
/** 紧凑矩阵里使用相同的方向规则，选择历史快照时不会显示“修”或“退”。 */
export function shortState(r: Review, c: Cursor, v: Verdict) {
  if (isPrimary(r, c)) return verdicts[v].short
  return v === 'fixed' ? '右✓' : v === 'regressed' ? '右×' : verdicts[v].short
}
export const resultLabels = {
  regressed: '新增偏差',
  open: '仍有偏差',
  missing: '记录不全',
  changed: '变化待定',
  fixed: '符合预期',
  same: '符合预期',
  observe: '仅观察',
} as const

/** 结构相等不依赖对象字段顺序，数组的顺序则属于业务结果。 */
export function equal(a: Value | undefined, b: Value | undefined): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => equal(v, b[i]))
  if (Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
}
/** 判断一个版本是否符合独立预期，始终区分未提供和显式空值。 */
export function check(f: Frame, key: string): CheckState {
  if (!Object.hasOwn(f.values, key) || f.values[key] === undefined) return 'unknown'
  if (f.policy === 'observe' || f.expected === undefined) return 'observe'
  return equal(f.values[key], f.expected) ? 'pass' : 'fail'
}
/** 一前一后只算一个时刻。缺少预期时，变化也不能直接算缺陷。 */
export function verdict(f: Frame, from = 'before', to = 'after'): Verdict {
  const a = check(f, from),
    b = check(f, to)
  if (a === 'unknown' || b === 'unknown') return 'missing'
  if (b === 'observe') return equal(f.values[from], f.values[to]) ? 'observe' : 'changed'
  if (b === 'pass') return a === 'pass' ? 'same' : 'fixed'
  return a === 'pass' ? 'regressed' : 'open'
}
/** 展平场景，在统计和图表间共用同一套比较基准。 */
export function points(r: Review, from = r.versions[0]!.id, to = r.versions[1]!.id): Point[] {
  return r.scenes.flatMap((scene) =>
    scene.frames.map((frame) => ({ scene, frame, verdict: verdict(frame, from, to) })),
  )
}
/** 汇总所有实际记录。应用层示例不会把没有执行的测试补成成功。 */
export function counts(rows: Point[]) {
  const totals: Record<Verdict, number> = {
    same: 0,
    fixed: 0,
    open: 0,
    regressed: 0,
    missing: 0,
    changed: 0,
    observe: 0,
  }
  for (const row of rows) totals[row.verdict]++
  return totals
}
/** 选择最应关注的结果作为列表提示，不构成合入决定。 */
export function dominant(rows: Point[]): Verdict {
  const results = counts(rows)
  return verdictOrder.find((key) => results[key]) ?? 'observe'
}
/** 复核清单包含需要确认但无法直接定性的改动。 */
export function needsAttention(v: Verdict) {
  return ['regressed', 'open', 'changed', 'missing'].includes(v)
}
/** 生成不含 HTML 的简洁结果，供表格、搜索和导出复用。 */
export function plain(v: Value | undefined): string {
  if (v === undefined) return '未记录'
  if (v === null) return 'null'
  if (v === '') return '空字符串'
  if (Array.isArray(v)) return v.length ? v.map(plain).join(' → ') : '空列表'
  if (typeof v === 'object')
    return (
      Object.entries(v)
        .map(([k, val]) => k + ' ' + plain(val))
        .join(' · ') || '空对象'
    )
  return typeof v === 'boolean' ? (v ? '是' : '否') : String(v)
}
/** 数字显示保留场景指定的单位。 */
export function display(v: Value | undefined, unit = '') {
  return plain(v) + (typeof v === 'number' && unit ? ' ' + unit : '')
}
/** 提取两列第一处实质区别，用于空间有限的复核清单。完整记录在详情中保留。 */
export function firstDifference(a: Value | undefined, b: Value | undefined, unit = ''): [string, string] {
  if (!equal(a, b) && Array.isArray(a) && Array.isArray(b)) {
    const idx =
      Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).find((i) => !equal(a[i], b[i])) ?? 0
    return [a, b].map((v) => '第 ' + (idx + 1) + ' 项 · ' + (v.length > idx ? plain(v[idx]) : '无此项')) as [
      string,
      string,
    ]
  }
  if (
    !equal(a, b) &&
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const k = [...new Set([...Object.keys(a), ...Object.keys(b)])].find((k) => !equal(a[k], b[k]))
    if (k !== undefined) return [k + ' · ' + plain(a[k]), k + ' · ' + plain(b[k])]
  }
  if (typeof a === 'string' && typeof b === 'string' && a !== b) {
    let i = 0
    while (i < a.length && i < b.length && a[i] === b[i]) i++
    if (i > 10) return ['…' + a.slice(i - 4), '…' + b.slice(i - 4)]
  }
  return [display(a, unit), display(b, unit)]
}
/** 从自由文本索引中查找每一个检索词。 */
export function match(query: string, ...haystack: unknown[]) {
  const index = haystack.flat(Infinity).join(' ').toLocaleLowerCase()
  return query
    .toLocaleLowerCase()
    .trim()
    .split(/\s+/)
    .every((k) => index.includes(k))
}
/** 统一标签和可计算的运行结果。 */
export function facets(review: Review, custom: string[] = []): Filters {
  const rows = points(review)
  const status = rows.length ? resultLabels[dominant(rows)] : '尚未取样'
  const kinds = [...new Set(review.findings?.map((f) => f.kind || '记录'))]
  return {
    ...review.labels,
    ...(kinds.length ? { 发现: kinds } : {}),
    仓库: [review.repo],
    状态: [status],
    ...(custom.length ? { 我的标签: custom } : {}),
  }
}
/** 同类可多选，切换不同维度会逐步缩小候选范围。 */
export function accepts(labels: Filters, filter: Filters) {
  return Object.entries(filter).every(
    ([name, keys]) =>
      !keys.length || (Object.hasOwn(labels, name) && keys.some((key) => labels[name]?.includes(key))),
  )
}
/** 点击已有选项即移除，最后一项移除后不再保留空分组。 */
export function toggleFilter(current: Filters, name: string, tag: string): Filters {
  const keys = current[name] || [],
    result = { ...current }
  if (!keys.includes(tag)) result[name] = [...keys, tag]
  else if (keys.length === 1) delete result[name]
  else result[name] = keys.filter((key) => key !== tag)
  return result
}
/** 不受缺失的旧链接影响，定位到最近有效的步骤。 */
export function clampStep(n: number | undefined, count: number, fallback = 0) {
  const step = n !== undefined && Number.isFinite(n) ? Math.floor(n) : fallback
  return Math.max(0, Math.min(count - 1, step))
}
/** 把实际展示的问题与步骤记入定位。导读打开首个异常或最终结果，时序从相应箭头继续。 */
function structurePosition(
  r: Review,
  c: Partial<Cursor>,
  scene: string | undefined,
  step: number,
): Partial<Cursor> {
  const data = r.structure
  if (!data) return {}
  const map = !data.flows.length ? 'classes' : c.map || ((c.symbol || c.edge) && !c.flow ? 'classes' : 'guide')
  const path = data.flows.find((f) => f.id === c.flow)
  if (map === 'classes') {
    const symbol =
      data.nodes.find((n) => n.id === c.symbol) || data.nodes.find((n) => n.change === 'modified') || data.nodes[0]
    return {
      map,
      symbol: symbol?.id,
      edge: c.edge && data.links[c.edge - 1] ? c.edge : undefined,
      flow: path?.id,
      hop: path ? c.hop : undefined,
    }
  }
  const flow =
    path ||
    data.flows.find((f) => f.scene === scene && f.step === step + 1) ||
    data.flows.find((f) => f.scene === scene) ||
    data.flows[0]!
  const firstIssue = flow.steps.findIndex((s) => s.issue) + 1
  let hop = c.hop && flow.steps[c.hop - 1] ? c.hop : firstIssue || (map === 'guide' ? flow.steps.length : 1)
  if (map === 'guide' && flow.stages?.length) {
    hop = (flow.stages.find((s) => s.hop >= hop) || flow.stages.at(-1)!).hop
  }
  return { map, flow: flow.id, hop, symbol: undefined, edge: undefined }
}
/** 用同一套位置选取逻辑服务主视图、弹出预览、矩阵和深链接。 */
export function cursorFor(review: Review, change: Partial<Cursor> = {}): Cursor {
  const { initial } = review
  const left = review.versions.find((v) => v.id === change.left)?.id ?? review.versions[0]!.id
  const right =
    review.versions.find((v) => v.id === change.right && v.id !== left)?.id ??
    review.versions.find((v) => v.id !== left)!.id
  const scene = review.scenes.find((q) => q.id === (change.scene ?? initial?.case)) ?? review.scenes[0]
  const count = scene?.frames.length ?? 0
  const isStart = scene?.id === (initial?.case || review.scenes[0]?.id)
  const issue = scene?.frames.findIndex((f) => needsAttention(verdict(f, left, right))) ?? -1
  const first = scene?.frames.findIndex((f) => verdict(f, left, right) === 'fixed') ?? -1
  const automatic = issue >= 0 ? issue : first >= 0 ? first : 0
  const start = isStart && initial?.step ? initial.step - 1 : automatic
  const step = clampStep(change.step, count, start)
  const peer = clampStep(
    change.peer,
    count,
    isStart && initial?.peer ? initial.peer - 1 : Math.min(step + 1, count - 1),
  )
  const mode = change.mode ?? (isStart ? initial?.mode : undefined) ?? 'versions'
  const view =
    change.view ??
    initial?.view ??
    (count ? 'compare' : review.structure ? 'structure' : review.patch ? 'C02' : 'evidence')
  return {
    ...change,
    ...(view === 'structure' ? structurePosition(review, change, scene?.id, step) : {}),
    review: review.id,
    revision: revisionOf(review),
    scene: scene?.id ?? '',
    step,
    peer,
    left,
    right,
    view,
    mode: count < 2 && mode === 'moments' ? 'versions' : mode,
  }
}
/** 简短引用，缺少编号的外部资料也能显示。 */
export function reference(review: Review) {
  return review.number != null ? '#' + String(review.number).replace(/^#/, '') : review.id
}
/** 由当前帧查找解释该行为的源码。 */
export function locateSource(review: Review, scene?: Scene, frame?: Frame) {
  return review.sources.find((s) => s.id === (frame?.source || scene?.source))
}
/** 对照面板和批注导出采用相同的版本、时刻组合。历史笔记引用已删除的版本时保留版本名。 */
export function selectionsFor(review: Review, c: Cursor, mode: CompareMode = c.mode) {
  const ids =
    mode === 'moments'
      ? [c.right, c.right]
      : mode === 'all'
        ? review.versions.map((v) => v.id)
        : mode === 'expected'
          ? [c.right]
          : [c.left, c.right]
  return ids.map((id, i) => ({
    version: review.versions.find((v) => v.id === id) ?? { id, label: id },
    index: i && mode === 'moments' ? c.peer : c.step,
  }))
}
/** 同一编号的 MR 再次推送后，不能继承上一轮读完的标记。无提交信息时仍能用普通记录。 */
export function revisionOf(r: Review) {
  const base = r.base || r.versions[0]?.sha
  const head = r.head || r.versions[1]?.sha
  return base || head ? [base, head].join('..') : undefined
}
/** 列表保留旧版批注，但当前详情和导出只引用属于这次对照的内容。 */
export function sameRevision(r: Review, p: Cursor) {
  return r.id === p.review && revisionOf(r) === p.revision
}
/** 判断两个位置是否是同一记录，忽略当前使用了哪种视图。 */
export function pointKey(c: Pick<Cursor, 'review' | 'scene' | 'step' | 'revision'>) {
  return JSON.stringify(c.revision ? [c.review, c.scene, c.step, c.revision] : [c.review, c.scene, c.step])
}
