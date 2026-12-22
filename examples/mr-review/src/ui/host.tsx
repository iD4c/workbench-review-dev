import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentType, Dispatch, ReactNode, SetStateAction } from 'react'
import type { Annotation, Cursor, Filters, Frame, Review, Scene, Value, Version } from '../core/types'
import { accepts, cursorFor, facets, sameRevision } from '../core/engine'
import { fragment, move, pages, parseRoute, supportsFilters } from '../core/routes'
import type { FilterPage, Page, Route } from '../core/routes'
import { loadReviews } from '../core/normalize'
import { initialPreferences, readPreferences } from '../core/personal'
import type { Preferences } from '../core/personal'

/** 上层可以注册纯展示组件。一个组件只能看到当前选择和显式提供的值。 */
export interface ResultProps {
  review: Review
  scene: Scene
  frame: Frame
  version: Version
  value: Value
  expected?: Value
  compact: boolean
}
/** 自定义页面和实验选择器共享主界面的位置，切换时自动同步标题、链接和批注。 */
export interface ViewProps {
  review: Review
  scene: Scene
  frame: Frame
  cursor: Cursor
  select: (change: Partial<Cursor>, replace?: boolean) => void
}
/** 可信业务扩展可替换单元格，注册自有视图，或提供本地可重复的参数实验。 */
export interface Extension {
  id: string
  allowPreview?: boolean
  result?: ComponentType<ResultProps>
  lab?: ComponentType<ViewProps>
  views?: { id: string; label: string; render: ComponentType<ViewProps> }[]
}
/** 框架的宿主配置。独立页面采用 hash，嵌入其它产品可选择 memory。 */
export interface WorkbenchProps {
  reports: unknown
  extensions?: Extension[]
  storageKey?: string
  routing?: 'memory' | 'hash'
  title?: string
  initialHash?: string
  standalone?: (reviews: Review[]) => string
  onChange?: (route: Route) => void
}
export type Overlay =
  | { id: 'search' | 'import' | 'about' | 'export' | 'help' | 'filters' | 'personal' }
  | { id: 'zoom'; uri: string; label: string }
  | { id: 'annotate'; position: Cursor; quote?: string; note?: Annotation }
  | { id: 'tags'; review: Review }
  | { id: 'inspect'; version: string; step: number }
  | { id: 'choose'; review?: Review }
  | { id: 'copy'; value: string; label: string }

export type ListScope = 'all' | 'attention' | 'local'
interface Host {
  preview?: boolean
  standalone?: WorkbenchProps['standalone']
  title: string
  items: Review[]
  scoped: Review[]
  problems: string[]
  route: Route
  active?: Review
  extensions: Extension[]
  prefs: Preferences
  setPrefs: Dispatch<SetStateAction<Preferences>>
  clearPreferences: () => void
  storageError: boolean
  root: React.RefObject<HTMLDivElement | null>
  session: Map<string, unknown>
  filters: Filters
  setFilters: (filters: Filters, target?: FilterPage) => void
  query: string
  setQuery: (s: string) => void
  only: ListScope
  setOnly: (s: ListScope) => void
  routing: 'hash' | 'memory'
  overlay?: Overlay
  show: (dialog?: Overlay) => void
  notify: (msg: string) => void
  page: (name: Exclude<Page, 'detail'>) => void
  open: (r: Review, initial?: Partial<Cursor>, replace?: boolean) => void
  select: (change: Partial<Cursor>, replace?: boolean) => void
  at: (c: Cursor) => void
  link: (c: Cursor) => string
  add: (entries: Review[]) => Review[]
  isImported: (id: string) => boolean
  remove: (r: Review) => void
  toast: string
  drawer: boolean
  setDrawer: (v: boolean) => void
}
const Context = createContext<Host | null>(null)
/** 供可独立使用的通用控件读取宿主，无需强制外层提供上下文。 */
export function useOptionalHost() {
  return useContext(Context)
}
/** 在同一工作区内往返时保留条件，避免把列表筛选写入报告或全局存储。 */
export function useRetained<T>(key: string, initial: T) {
  const { session, route } = useHost()
  if (route.filters && supportsFilters(route.page)) key += ':' + JSON.stringify(route.filters)
  const [value, setValue] = useState<T>(() => (session.has(key) ? (session.get(key) as T) : initial))
  useEffect(() => {
    session.set(key, value)
  }, [session, key, value])
  return [value, setValue] as const
}

/** 为当前视图提供只读资料和集中式交互动作。 */
export function useHost() {
  const v = useContext(Context)
  if (!v) throw Error('请把视图放在 ReviewWorkbench 里。')
  return v
}
/** 缩略图与详情共用原始组件树，位置和交互与真正的审阅页隔离。 */
export function PreviewScope({
  item,
  position,
  children,
}: {
  item: Review
  position: Cursor
  children: ReactNode
}) {
  const host = useHost()
  const [session] = useState(() => new Map<string, unknown>())
  const extensions = host.extensions.filter((ext) => ext.allowPreview)
  return (
    <Context.Provider
      value={{
        ...host,
        session,
        extensions,
        active: item,
        route: { page: 'detail', position },
        preview: true,
        overlay: undefined,
        select: () => {},
        open: () => {},
        show: () => {},
        setPrefs: () => {},
        notify: () => {},
        page: () => {},
        at: () => {},
      }}
    >
      {children}
    </Context.Provider>
  )
}
/** 获取选中报告，允许导入只有 Git 补丁、没有测试场景的初稿。 */
export function useReport() {
  const h = useHost(),
    review = h.active,
    cursor = h.route.position
  if (!review || !cursor) throw Error('当前没有选中的审阅。')
  return { ...h, review, cursor }
}
/** 有行为采样的视图直接取当前时刻。 */
export function useSelection(): ViewProps {
  const { review, cursor, select } = useReport()
  const scene = review.scenes.find((x) => x.id === cursor.scene) ?? review.scenes[0]
  if (!scene) throw Error('此视图需要至少一次实际取样。')
  return { review, cursor, select, scene, frame: scene.frames[cursor.step] ?? scene.frames[0]! }
}
/** 把浏览器导航、本地个人状态和外部数据分开。 */
export function HostProvider({
  children,
  reports,
  extensions = [],
  title = '审阅台',
  routing = 'hash',
  storageKey = 'review-workbench.v1',
  initialHash,
  standalone,
  onChange,
}: WorkbenchProps & { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const [session] = useState(() => new Map<string, unknown>())
  const onRoute = useRef(onChange)
  onRoute.current = onChange
  const initial = useMemo(() => loadReviews(reports), [reports])
  const [added, setAdded] = useState<Review[]>([])
  const items = useMemo(() => [...added, ...initial.reviews], [added, initial.reviews])
  const [route, setRoute] = useState<Route>(() =>
    parseRoute(
      initialHash ?? (routing === 'hash' && typeof window !== 'undefined' ? window.location.hash : ''),
      items,
    ),
  )
  const [overlay, show] = useState<Overlay>()
  const [drawer, setDrawer] = useState(false)
  const [toast, setToast] = useState('')
  const filters = route.filters ?? {}
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState<ListScope>('all')
  const [prefs, setPrefs] = useState(() => (storageKey ? readPreferences(storageKey) : initialPreferences))
  const [storageError, setStorageError] = useState(false)
  const timer = useRef(0)
  const active = items.find((r) => r.id === route.position?.review)
  const scoped = useMemo(() => {
    const current = route.filters
    if (!current) return items
    return items.filter((r) => accepts(facets(r, prefs.labels[r.id]), current))
  }, [items, prefs.labels, route.filters])
  /** 写入仅属于这个实例的偏好项。存储受限时仍可导出当前记录。 */
  useEffect(() => {
    if (!storageKey || prefs === initialPreferences) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(prefs))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }, [prefs, storageKey])
  useEffect(() => {
    if (routing !== 'hash') return
    /** 读取浏览器前进、后退和手动粘贴的深链接。 */
    function restore() {
      setRoute(parseRoute(location.hash, items))
      setQuery('')
      setOnly('all')
      show(undefined)
      setDrawer(false)
    }
    window.addEventListener('hashchange', restore)
    return () => window.removeEventListener('hashchange', restore)
  }, [items, routing])
  useEffect(() => {
    if (routing === 'hash') document.title = (active ? active.title : pages[route.page]) + ' · ' + title
    onRoute.current?.(route)
  }, [route, active?.title, routing, title])
  useEffect(() => {
    /** 快捷搜索和帮助。编辑时不拦截普通文字按键。 */
    function shortcut(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        (routing === 'memory' && !root.current?.contains(e.target as Node))
      )
        return
      if (root.current?.querySelector('dialog[open]')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show({ id: 'search' })
        return
      }
      if (e.key === 'Escape') setDrawer(false)
      if (
        !(e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable],dialog') &&
        e.key === '?'
      ) {
        e.preventDefault()
        show({ id: 'help' })
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('keydown', shortcut)
      clearTimeout(timer.current)
    }
  }, [routing])
  /** 短消息由同一个区域向读屏器播报。 */
  function notify(message: string) {
    setToast(message)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 2800)
  }
  /** 统一处理导航，播放时替换记录，不给浏览器后退栈塞入几十步。 */
  function navigate(next: Route, replace = false) {
    if (routing === 'hash') {
      const hash = fragment(next)
      if (hash !== location.hash) {
        try {
          history[replace ? 'replaceState' : 'pushState'](null, '', hash)
        } catch {
          /* 嵌入的预览不允许改地址时保留内存导航。 */
        }
      }
    }
    if (next.position) {
      const p = next.position
      setPrefs((prev) => ({ ...prev, recent: { ...prev.recent, [p.review]: p } }))
    }
    setDrawer(false)
    show(undefined)
    setRoute(next)
  }
  /** 跨页面打开一组标签时重置临时搜索，避免上一页输入的词把本次结果藏起来。 */
  function setFilters(next: Filters, target?: FilterPage) {
    const page = target ?? (supportsFilters(route.page) ? route.page : 'reviews')
    if (target) {
      setQuery('')
      setOnly('all')
    }
    const filters = Object.keys(next).length ? next : undefined
    navigate({ page, filters }, page === route.page)
  }
  /** 打开某条报告，明确指定的位置优先于上次停留的地方。 */
  function open(r: Review, patch?: Partial<Cursor>, replace = false) {
    const recent = prefs.recent[r.id]
    const start = patch ?? (recent && sameRevision(r, recent) ? recent : {})
    navigate(
      { page: 'detail', position: cursorFor(r, start), filters: scoped.includes(r) ? route.filters : undefined },
      replace,
    )
  }
  /** 在同一条报告内切换场景、步骤、版本、源码和视图。 */
  function select(patch: Partial<Cursor>, replace = false) {
    if (active && route.position)
      navigate({ ...route, page: 'detail', position: move(active, route.position, patch) }, replace)
  }
  /** 跳到批注或最近阅读位置。 */
  function at(p: Cursor) {
    const item = items.find((x) => sameRevision(x, p))
    if (item) open(item, p)
    else notify('请先导入这条批注对应的原版报告。')
  }
  /** 返回供浏览器打开的同一份证据链接。 */
  function link(p: Cursor) {
    return (routing === 'hash' ? location.href.split('#')[0] : '') + fragment({ page: 'detail', position: p })
  }
  /** 同名数据始终保留为两份，避免覆盖原样本。 */
  function add(reports: Review[]) {
    const keys = new Set(items.map((r) => r.id))
    const incoming = reports.map((r) => {
      let id = r.id,
        index = 2
      while (keys.has(id)) id = r.id + '-' + index++
      keys.add(id)
      return { ...r, id }
    })
    setAdded((prev) => [...incoming, ...prev])
    return incoming
  }
  /** 只从当前标签页移除手动导入的记录，不删除磁盘文件和批注。 */
  function remove(item: Review) {
    setAdded((prev) => prev.filter((r) => r.id !== item.id))
    navigate({ page: 'reviews' })
    notify('已从当前页面移除，原文件仍在。')
  }
  /** 只清理这个实例的浏览器记录。当前打开的文件和宿主的其他存储都保留。 */
  function clearPreferences() {
    try {
      if (storageKey) localStorage.removeItem(storageKey)
      setPrefs(initialPreferences)
      setStorageError(false)
      show(undefined)
      notify('已清除本页个人数据')
    } catch {
      notify('浏览器拒绝清除本页存储，请在当前浏览器检查网站数据权限。')
    }
  }
  const value: Host = {
    root,
    session,
    standalone,
    title,
    items,
    scoped,
    problems: initial.errors,
    route,
    active,
    extensions,
    prefs,
    setPrefs,
    clearPreferences,
    storageError,
    filters,
    setFilters,
    query,
    setQuery,
    only,
    setOnly,
    routing,
    overlay,
    show,
    notify,
    open,
    select,
    at,
    link,
    page: (name) => navigate({ page: name, filters: supportsFilters(name) ? route.filters : undefined }),
    add,
    remove,
    isImported: (id) => added.some((r) => r.id === id),
    toast,
    drawer,
    setDrawer,
  }
  return <Context.Provider value={value}>{children}</Context.Provider>
}
