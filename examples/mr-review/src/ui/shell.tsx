import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Boxes,
  CheckCheck,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  ClipboardList,
  Download,
  FileUp,
  GitPullRequest,
  Inbox,
  Link2,
  ListFilter,
  Menu,
  MessagesSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Tags,
  TriangleAlert,
  X,
} from 'lucide-react'
import type { ReactNode } from 'react'
import {
  counts,
  dominant,
  needsAttention,
  pointKey,
  points,
  reference,
  revisionOf,
  verdicts,
} from '../core/engine'
import { pages } from '../core/routes'
import { catalog } from '../core/catalog'
import { acceptsFinding, indexLabels } from '../core/labels'
import { available } from './options'
import type { Review } from '../core/types'
import { Boundary, Button, cx, IconButton } from './atoms'
import { useHost } from './host'

/** 小尺寸也能认出的合并分支标志。 */
export function Logo() {
  return (
    <svg viewBox="0 0 36 36" className="logo" fill="none" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#087E65" />
      <path d="M11 11.5v13m14-13v2.7C25 22 11 14 11 24.5" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="11" cy="10" r="3.15" fill="white" />
      <circle cx="11" cy="26" r="3.15" fill="white" />
      <circle cx="25" cy="10" r="3.15" fill="#B9F3CB" />
    </svg>
  )
}
/** 从全局复核列表、侧栏计数和逐步检查里使用同一个点标识。 */
export function pendingRows(items: Review[], checked: string[]) {
  const done = new Set(checked)
  return items.flatMap((r) =>
    points(r)
      .filter((row) => needsAttention(row.verdict))
      .map((row) => {
        const key = pointKey({ review: r.id, revision: revisionOf(r), scene: row.scene.id, step: row.frame.index })
        return { ...row, review: r, key, seen: done.has(key) }
      }),
  )
}
/** 全局导航不依赖任何具体业务。 */
function Side() {
  const {
    title,
    page,
    items,
    active,
    route,
    open,
    prefs,
    setPrefs,
    show,
    drawer,
    setDrawer,
    filters,
    setFilters,
    scoped,
    extensions,
  } = useHost()
  const pending = useMemo(() => pendingRows(scoped, prefs.checked), [scoped, prefs.checked])
  const repos = useMemo(() => Array.from(new Set(items.map((r) => r.repo))), [items])
  const findings = scoped.reduce(
    (n, r) => n + (r.findings?.filter((f) => acceptsFinding(f, filters)).length || 0),
    0,
  )
  const viewCount = useMemo(
    () =>
      route.filters
        ? new Set(scoped.flatMap((r) => available(r, extensions).map((v) => v.id))).size
        : catalog.length,
    [scoped, extensions, route.filters],
  )
  const tags = useMemo(
    () => [...indexLabels(items, prefs.labels).values()].reduce((sum, group) => sum + group.size, 0),
    [items, prefs.labels],
  )
  const nav = [
    ['reviews', Inbox, scoped.length],
    ...(items.some((r) => r.findings?.length) ? [['findings', ClipboardList, findings] as const] : []),
    ['queue', ListFilter, pending.filter((x) => !x.seen).length],
    ['notes', MessagesSquare, prefs.notes.filter((x) => !x.done).length],
    ['labels', Tags, tags],
    ['gallery', Boxes, viewCount],
  ] as const
  return (
    <>
      {drawer && <button aria-label="收起导航" className="scrim" onClick={() => setDrawer(false)} />}
      <aside className={cx('side', drawer && 'shown')}>
        <div className="side-brand">
          <Logo />
          <strong>{title}</strong>
          <IconButton
            className="desktop"
            icon={PanelLeftClose}
            label="折叠导航"
            onClick={() => setPrefs((s) => ({ ...s, rail: false }))}
          />
          <IconButton className="narrow" icon={X} label="收起导航" onClick={() => setDrawer(false)} />
        </div>
        <button className="search-open" onClick={() => show({ id: 'search' })}>
          <Search size={15} />
          <span>搜索审阅或场景</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav className="side-nav" aria-label="工作区">
          {nav.map(([k, Icon, n]) => (
            <button key={k} aria-current={route.page === k ? 'page' : undefined} onClick={() => page(k)}>
              <Icon size={17} />
              <span>{pages[k]}</span>
              <b>{n}</b>
            </button>
          ))}
        </nav>
        <div className="side-scroll">
          {repos.map((repo) => (
            <section className="repo-block" key={repo}>
              <button
                type="button"
                className="repo-label"
                title={'只看 ' + repo}
                aria-label={'只看仓库 ' + repo}
                aria-pressed={filters['仓库']?.includes(repo) || false}
                onClick={() => setFilters({ 仓库: [repo] }, 'reviews')}
              >
                <span>
                  {repos.some((other) => other !== repo && other.split('/').at(-1) === repo.split('/').at(-1))
                    ? repo
                    : repo.split('/').at(-1)}
                </span>
                <span>{items.filter((r) => r.repo === repo).length}</span>
              </button>
              {items
                .filter((r) => r.repo === repo)
                .map((r) => {
                  const rows = points(r),
                    v = dominant(rows),
                    n = counts(rows)
                  return (
                    <button
                      className={cx('recent', r.id === active?.id && 'current')}
                      key={r.id}
                      onClick={() => open(r)}
                      title={r.title + ' · ' + (n.regressed + n.open) + ' 个偏差时刻'}
                      aria-current={r.id === active?.id ? 'page' : undefined}
                    >
                      <span className="recent-num">{reference(r)}</span>
                      <span className="truncate">{r.title}</span>
                      <i
                        className={cx('dot', rows.length ? verdicts[v].tone : 'muted')}
                        aria-label={rows.length ? verdicts[v].label : '尚未取样'}
                      />
                    </button>
                  )
                })}
            </section>
          ))}
        </div>
        <div className="side-end">
          <Button className="wide" onClick={() => show({ id: 'import' })}>
            <FileUp size={16} />
            导入记录
          </Button>
          <div className="row">
            <Button className="grow" onClick={() => show({ id: 'about' })}>
              <BookOpen size={16} />
              使用说明
            </Button>
            <IconButton
              icon={prefs.theme === 'dark' ? Sun : Moon}
              label="切换明暗主题"
              onClick={() => setPrefs((v) => ({ ...v, theme: v.theme === 'dark' ? 'light' : 'dark' }))}
            />
          </div>
        </div>
      </aside>
    </>
  )
}
/** 复制链接失败时允许用户就地选中文本。 */
export async function copyText(text: string, done: () => void, fallback: () => void) {
  try {
    await navigator.clipboard.writeText(text)
    done()
  } catch {
    fallback()
  }
}
/** 折叠侧栏时，仍然能从顶部直接进入发现、复核和图表。 */
function CompactNav() {
  const { route, page, items } = useHost()
  const entries = [
    ['reviews', '列表'],
    ['findings', '发现'],
    ['queue', '复核'],
    ['notes', '批注'],
    ['labels', '标签'],
    ['gallery', '视图库'],
  ] as const
  return (
    <nav className="compact-nav" aria-label="页面导航">
      {entries.map(([key, short]) =>
        key === 'findings' && !items.some((r) => r.findings?.length) ? null : (
          <button
            key={key}
            type="button"
            data-page={key}
            aria-current={route.page === key ? 'page' : undefined}
            onClick={() => page(key)}
            aria-label={'前往' + pages[key]}
          >
            <span>{pages[key]}</span>
            <span>{short}</span>
          </button>
        ),
      )}
    </nav>
  )
}
/** 当前路径、切换项目和全局工具。 */
function Top() {
  const { route, page, prefs, setPrefs, active: r, show, setDrawer, link, notify, isImported, routing } = useHost()
  /** 将当前选择写入剪贴板，不自动分享。 */
  function copy() {
    const value = link(route.position!)
    copyText(
      value,
      () => notify('已复制当前证据的链接'),
      () => show({ id: 'copy', value, label: '当前链接' }),
    )
  }
  return (
    <header className="top">
      <IconButton className="narrow" icon={Menu} label="打开导航" onClick={() => setDrawer(true)} />
      {!prefs.rail && (
        <IconButton
          className="desktop"
          icon={PanelLeftOpen}
          label="展开导航"
          onClick={() => setPrefs((x) => ({ ...x, rail: true }))}
        />
      )}
      <div className="crumb">
        {r ? (
          <>
            <button className="backlist" onClick={() => page('reviews')}>
              审阅列表
            </button>
            <ChevronRight className="backlist" size={14} />
            <Button compact className="toggle-review" onClick={() => show({ id: 'choose', review: r })}>
              <GitPullRequest size={15} />
              <span className="truncate">{r.repo.split('/').at(-1)}</span>
              <b>{reference(r)}</b>
              <ChevronsUpDown size={14} />
            </Button>
          </>
        ) : (
          <>
            <Logo />
            <span className="current-page">{pages[route.page]}</span>
            <CompactNav />
          </>
        )}
      </div>
      <div className="top-acts">
        <IconButton icon={Search} label="快速搜索" className="narrow" onClick={() => show({ id: 'search' })} />
        {r ? (
          <>
            {r.url && (
              <a className="btn plain remote" href={r.url} rel="noreferrer" target="_blank">
                原始 {r.url.includes('github.com/') ? 'PR' : 'MR'}
                <ArrowUpRight size={14} />
              </a>
            )}
            <IconButton icon={Tags} label="管理本地标签" onClick={() => show({ id: 'tags', review: r })} />
            {routing === 'hash' && !isImported(r.id) && (
              <IconButton icon={Link2} label="复制当前链接" onClick={copy} />
            )}
            <span className="separator" />
            <Button kind="border" onClick={() => show({ id: 'export' })} aria-label="导出">
              <Download size={15} />
              <span className="wide-text">导出</span>
            </Button>
          </>
        ) : (
          <>
            <IconButton icon={CircleHelp} label="帮助" onClick={() => show({ id: 'help' })} />
            <Button
              kind="border"
              className="import-entry"
              aria-label="导入记录"
              onClick={() => show({ id: 'import' })}
            >
              <FileUp size={15} />
              <span>导入记录</span>
            </Button>
          </>
        )}
      </div>
    </header>
  )
}
/** 内容滚动和分栏独立，左右导航不会随大图移动。 */
export function Shell({ children, dialogs }: { children: ReactNode; dialogs: ReactNode }) {
  const { route, prefs, active, toast, storageError, problems, root, routing, session } = useHost()
  const main = useRef<HTMLDivElement>(null)
  const where =
    route.page +
    ':' +
    (active?.id || '') +
    ':' +
    (route.position?.view || '') +
    (route.filters ? ':' + JSON.stringify(route.filters) : '')
  useLayoutEffect(() => {
    const offset = route.page === 'detail' ? 0 : Number(session.get('scroll:' + where) || 0)
    main.current?.scrollTo(0, offset)
  }, [where, route.page, session])
  return (
    <div ref={root} data-routing={routing} className={cx('rw', !prefs.rail && 'no-rail')} data-theme={prefs.theme}>
      <Side />
      <div className="work-area">
        <Top />
        <div
          className="workspace"
          ref={main}
          onScroll={(e) => {
            if (route.page !== 'detail') session.set('scroll:' + where, e.currentTarget.scrollTop)
          }}
        >
          {(storageError || problems.length > 0) && (
            <div className="warning">
              <TriangleAlert size={16} />
              {storageError ? '浏览器不允许保存设置，离开前可以导出批注。' : problems.join(' · ')}
            </div>
          )}
          <Boundary key={where} label={pages[route.page]}>
            {children}
          </Boundary>
        </div>
      </div>
      {dialogs}
      <div className={cx('toast', !!toast && 'visible')} role="status">
        {toast && <CheckCheck size={16} />}
        {toast}
      </div>
    </div>
  )
}
