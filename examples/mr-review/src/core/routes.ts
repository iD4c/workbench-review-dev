import { cursorFor, verdictOrder } from './engine'
import { hasPair } from './normalize'
import type { Cursor, Filters, Review } from './types'

export type Page = 'reviews' | 'findings' | 'queue' | 'notes' | 'gallery' | 'labels' | 'detail'
export interface Route {
  page: Page
  position?: Cursor
  filters?: Filters
}
export type FilterPage = 'reviews' | 'findings' | 'queue' | 'gallery'
/** 四个页面都可以连续查看同一批 MR。标签总表和个人批注始终独立。 */
export function supportsFilters(page: Page): page is FilterPage {
  return page === 'reviews' || page === 'findings' || page === 'queue' || page === 'gallery'
}
/** 允许相同标签出现在不同组中，重复参数代表同组选了多项。 */
function readFilters(raw: string): Filters | undefined {
  const map = new Map<string, Set<string>>()
  for (const [key, value] of new URLSearchParams(raw)) {
    const group = key === 'repo' ? '仓库' : key.startsWith('label.') ? key.slice(6) : ''
    if (!group || group === '我的标签' || !value) continue
    const tags = map.get(group) ?? new Set<string>()
    tags.add(value)
    map.set(group, tags)
  }
  return map.size ? Object.fromEntries([...map].map(([group, tags]) => [group, [...tags]])) : undefined
}
/** 只把报告自带的标签放进可复制的地址，个人标签、搜索内容和阅读记录留在本机。 */
function filterQuery(filters?: Filters) {
  const params = new URLSearchParams()
  for (const [group, tags] of Object.entries(filters ?? {})) {
    if (group === '我的标签') continue
    for (const tag of tags) params.append(group === '仓库' ? 'repo' : 'label.' + group, tag)
  }
  return params.size ? '?' + params.toString() : ''
}
export const pages = {
  reviews: '审阅列表',
  findings: '审阅发现',
  queue: '待复核',
  notes: '我的批注',
  gallery: '视图库',
  labels: '标签分类',
  detail: '审阅',
}

/** 读取自己的 hash 段，浏览器查看同一份 HTML 时也支持前进与后退。 */
export function parseRoute(hash: string, items: Review[]): Route {
  // 单份界面报告直接打开实拍对照。显式列表、深链接和多份报告沿用原有入口。
  const only = items.length === 1 ? items[0] : undefined
  if (!hash && only && only.scenes.some((s) => s.frames.some((f) => hasPair(only, f)))) {
    return { page: 'detail', position: cursorFor(only) }
  }
  const [path = '', raw = ''] = hash.replace(/^#\/?/, '').split('?')
  const [kind, id, view, scene, num] = path.split('/').map((s) => {
    try {
      return decodeURIComponent(s)
    } catch {
      return s
    }
  })
  if (kind !== 'r') {
    const page =
      kind === 'queue' || kind === 'findings' || kind === 'notes' || kind === 'gallery' || kind === 'labels'
        ? kind
        : 'reviews'
    const filters = supportsFilters(page) ? readFilters(raw) : undefined
    return filters ? { page, filters } : { page }
  }
  const r = items.find((entry) => entry.id === id)
  if (!r) return { page: 'reviews' }
  const q = new URLSearchParams(raw)
  const mode = q.get('mode')
  const state: Partial<Cursor> = {
    view: view || undefined,
    scene: scene || undefined,
    step: num ? Number(num) - 1 : undefined,
    metric: q.get('metric') || undefined,
    residual: q.has('delta') || undefined,
    single: q.has('single') || undefined,
    tag: q.get('tag') || undefined,
    left: q.get('a') ?? undefined,
    right: q.get('b') ?? undefined,
    peer: q.has('ref') ? Number(q.get('ref')) - 1 : undefined,
    mode: mode === 'all' || mode === 'moments' || mode === 'versions' || mode === 'expected' ? mode : undefined,
    finding: Number(q.get('finding')) || undefined,
    ...(view === 'structure'
      ? {
          map:
            q.get('map') === 'classes'
              ? ('classes' as const)
              : q.get('map') === 'sequence'
                ? ('sequence' as const)
                : q.get('map') === 'guide'
                  ? ('guide' as const)
                  : undefined,
          symbol: q.get('symbol') || undefined,
          edge: Number(q.get('edge')) || undefined,
          flow: q.get('flow') || undefined,
          hop: Number(q.get('hop')) || undefined,
        }
      : {}),
    result: verdictOrder.find((k) => k === q.get('result')),
    source: q.get('code') ?? undefined,
    file: q.get('file') ?? undefined,
    line: q.has('line') ? Number(q.get('line')) : undefined,
    side: q.get('side') === 'left' ? 'left' : undefined,
  }
  return { page: 'detail', position: cursorFor(r, state) }
}
/** 分享的链接只包含定位信息，不包含实际审阅数据或用户批注。 */
export function fragment(route: Route) {
  const c = route.position
  if (route.page !== 'detail' || !c)
    return '#/' + route.page + (supportsFilters(route.page) ? filterQuery(route.filters) : '')
  const q = new URLSearchParams()
  q.set('a', c.left)
  q.set('b', c.right)
  q.set('mode', c.mode)
  if (c.finding && c.view === 'findings') q.set('finding', String(c.finding))
  if (c.view === 'structure') {
    if (c.map && c.map !== 'guide') q.set('map', c.map)
    if (c.symbol) q.set('symbol', c.symbol)
    if (c.edge) q.set('edge', String(c.edge))
    if (c.flow) q.set('flow', c.flow)
    if (c.hop) q.set('hop', String(c.hop))
  }
  if (c.result && c.view === 'C07') q.set('result', c.result)
  if (c.tag && c.view === 'C07') q.set('tag', c.tag)
  if (/^D0[1-4]$/.test(c.view)) {
    if (c.metric) q.set('metric', c.metric)
    if (c.residual) q.set('delta', '1')
    if (c.single && c.view !== 'D01') q.set('single', '1')
  }
  q.set('ref', String(c.peer + 1))
  if (c.source) q.set('code', c.source)
  if (c.file) q.set('file', c.file)
  if (c.line) q.set('line', String(c.line))
  if (c.side === 'left') q.set('side', 'left')
  return '#/r/' + [c.review, c.view, c.scene].map(encodeURIComponent).join('/') + '/' + (c.step + 1) + '?' + q
}
/** 切换场景时保留两个版本与正在阅读的视图，重置不再对应的步骤和源码。 */
export function move(r: Review, c: Cursor, patch: Partial<Cursor>): Cursor {
  const fresh = patch.scene !== undefined && patch.scene !== c.scene
  const next: Partial<Cursor> = fresh
    ? { review: c.review, view: c.view, left: c.left, right: c.right, mode: c.mode }
    : { ...c }
  if (
    fresh ||
    (patch.step !== undefined && patch.step !== c.step) ||
    (patch.view && patch.view !== 'C05' && patch.view !== 'C02')
  ) {
    delete next.source
    delete next.file
    delete next.line
    delete next.side
  }
  if (patch.view && patch.view !== 'findings') delete next.finding
  if (patch.view && patch.view !== 'structure') {
    delete next.map
    delete next.flow
    delete next.hop
    delete next.symbol
    delete next.edge
  }
  if ((patch.view && patch.view !== 'C07') || patch.left || patch.right) delete next.result
  if (patch.view && patch.view !== 'C07') delete next.tag
  if (patch.view && !/^D0[1-4]$/.test(patch.view)) {
    delete next.metric
    delete next.residual
    delete next.single
  }
  if (fresh && /^D0[1-4]$/.test(c.view)) {
    next.metric = c.metric
    next.residual = c.residual
    next.single = c.single
  }
  if (patch.left === c.right && !patch.right) next.right = c.left
  if (patch.right === c.left && !patch.left) next.left = c.right
  return cursorFor(r, { ...next, ...patch })
}
