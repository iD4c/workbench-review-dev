import { useMemo, useState } from 'react'
import {
  Activity,
  AlignEndHorizontal,
  ArrowDownWideNarrow,
  ArrowUpRight,
  Box,
  Boxes,
  Braces,
  CalendarClock,
  ChartColumn,
  ChartLine,
  ChartNoAxesCombined,
  ChartScatter,
  Check,
  ChevronsRight,
  ClipboardCheck,
  Columns2,
  Columns3,
  FileCode2,
  FileDiff,
  Filter,
  Flame,
  Focus,
  FolderTree,
  Frame,
  GitBranch,
  GitCompareArrows,
  GitFork,
  GitMerge,
  Grid2X2,
  Group,
  History,
  ListChecks,
  MapPinned,
  MousePointer2,
  Network,
  PanelsTopLeft,
  Play,
  Radio,
  Route,
  Rows3,
  Search,
  Shapes,
  SlidersHorizontal,
  Split,
  SquareStack,
  Star,
  StepForward,
  Table2,
  TableProperties,
  Workflow,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { byView, catalog, families } from '../core/catalog'
import type { ViewInfo } from '../core/catalog'
import { match, reference } from '../core/engine'
import type { Review } from '../core/types'
import { Button, cx, Dialog, Empty, IconButton, Segmented, Select } from './atoms'
import { useHost, useReport, useRetained } from './host'
import { available, extraOf, viewPosition } from './options'
import { Miniature } from './miniature'
import { AppliedLabels, PageHead } from './library'

const types: LucideIcon[] = [
  Workflow,
  GitFork,
  GitBranch,
  ChevronsRight,
  Rows3,
  CalendarClock,
  AlignEndHorizontal,
  Flame,
  Radio,
  Play,
  FolderTree,
  Network,
  Route,
  GitMerge,
  Split,
  Filter,
  Grid2X2,
  MapPinned,
  Braces,
  Table2,
  Columns2,
  FileDiff,
  Columns3,
  ClipboardCheck,
  FileCode2,
  GitCompareArrows,
  TableProperties,
  ListChecks,
  Frame,
  ChartLine,
  ChartColumn,
  ChartScatter,
  ChartNoAxesCombined,
  Grid2X2,
  ArrowDownWideNarrow,
  Activity,
  Group,
  PanelsTopLeft,
  Focus,
  StepForward,
  SlidersHorizontal,
  Box,
  Shapes,
  History,
  SquareStack,
]
const iconMap = new Map(catalog.map((item, i) => [item.id, types[i]]))
const colors = ['jade', 'indigo', 'ocean', 'amber', 'purple']
/** 为视图保留稳定的图标和分组。 */
export function ViewSymbol({ info }: { info: ViewInfo }) {
  const Icon = iconMap.get(info.id) ?? Boxes
  return (
    <span className={'view-symbol ' + colors[families.findIndex((f) => f === info.family)]}>
      <Icon size={19} />
    </span>
  )
}
/** 推荐视图由记录选择，收藏则只跟随使用者。 */
export function Favorite({ id }: { id: string }) {
  const { prefs, setPrefs } = useHost(),
    starred = prefs.stars.includes(id)
  return (
    <IconButton
      className={cx('favorite', starred && 'starred')}
      icon={Star}
      size={15}
      label={(starred ? '取消收藏 ' : '收藏 ') + (byView.get(id)?.name || id)}
      aria-pressed={starred}
      onClick={() =>
        setPrefs((p) => ({ ...p, stars: starred ? p.stars.filter((k) => k !== id) : [...p.stars, id] }))
      }
    />
  )
}
/** 在原页面内选图，不离开手头这条记录。 */
export function ViewPicker({ close }: { close: () => void }) {
  const { review: r, cursor: c, extensions, prefs, open } = useReport()
  const [q, setQ] = useState('')
  const all = available(r, extensions)
  const entries = all.filter((info) => match(q, info.id, info.name, info.family, info.question))
  const extras = extraOf(r, extensions)
  const quick = [...new Set([...prefs.stars, ...(r.views || [])])].filter((id) => all.some((x) => x.id === id))
  /** 模态框关闭后直接选中适用的场景，保留浏览器后退位置。 */
  function choose(id: string) {
    close()
    open(r, viewPosition(r, id, c))
  }
  return (
    <Dialog title={'可用视图 · ' + (all.length + extras.length)} size="wide" close={close}>
      <div className="query-field big">
        <Search size={16} />
        <input
          data-focus
          type="search"
          placeholder="按视图或问题查找"
          aria-label="查找视图"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {!q && quick.length > 0 && (
        <div className="row wrap">
          {quick.map((id) => (
            <Button key={id} kind="soft" onClick={() => choose(id)}>
              {prefs.stars.includes(id) && <Star size={13} />}
              {byView.get(id)?.name}
            </Button>
          ))}
        </div>
      )}
      {extras.length > 0 && (
        <div className="row wrap">
          {extras.map((e) => (
            <Button key={e.id} kind="border" onClick={() => choose(e.id)}>
              <MousePointer2 size={14} />
              {e.label}
            </Button>
          ))}
        </div>
      )}
      {families.map((f) => {
        const list = entries.filter((x) => x.family === f)
        return list.length ? (
          <div className="pick-group" key={f}>
            <h3>{f}</h3>
            <div>
              {list.map((x) => (
                <button
                  className={cx(c.view === x.id && 'selected')}
                  key={x.id}
                  title={x.question}
                  onClick={() => choose(x.id)}
                >
                  <ViewSymbol info={x} />
                  {x.name}
                  {x.id === c.view ? <Check size={14} /> : <span className="code-id">{x.id}</span>}
                </button>
              ))}
            </div>
          </div>
        ) : null
      })}
      {!entries.length && !extras.length && <Empty label="这份报告缺少对应的材料，试试视图库里的其他报告" />}
    </Dialog>
  )
}
/** 展示每种图表可使用的真实记录，从列表直接选择要核对的合并请求。 */
function ViewTile({
  info: x,
  offers,
  locked,
  visual,
}: {
  info: ViewInfo
  offers: Review[]
  locked: boolean
  visual: boolean
}) {
  const { open, extensions } = useHost()
  const [id, setId] = useRetained('views.' + x.id, '')
  const r = offers.find((o) => o.id === id) || offers[0]
  /** 默认按报告提供的推荐顺序选样例。 */
  function enter() {
    if (r) open(r, viewPosition(r, x.id))
  }
  return (
    <article className="view-tile" data-view={x.id}>
      <div className="row spread">
        <button className="tile-title" disabled={!r} onClick={enter}>
          <ViewSymbol info={x} />
          <strong>{x.name}</strong>
          <code className="code-id">{x.id}</code>
        </button>
        <Favorite id={x.id} />
      </div>
      {visual && r && (x.need !== 'lab' || extensions.some((e) => e.id === r.extension?.id && e.allowPreview)) && (
        <Miniature item={r} id={x.id} enter={enter} />
      )}
      <p>{x.question}</p>
      <div className="row spread">
        {r ? (
          locked || offers.length === 1 ? (
            <span className="subtle">
              {r.repo.split('/').at(-1)} {reference(r)}
            </span>
          ) : (
            <Select
              label={x.name + '示例'}
              value={r.id}
              onChange={setId}
              options={offers.map((o) => [o.id, reference(o) + ' ' + o.title])}
            />
          )
        ) : (
          <small>没有相应材料</small>
        )}
        <Button compact disabled={!r} className="link" aria-label={'打开 ' + x.id + ' ' + x.name} onClick={enter}>
          查看 <ArrowUpRight size={14} />
        </Button>
      </div>
    </article>
  )
}
/** 目录列出所有视图或只选当前数据真正能打开的视图。 */
export function Gallery() {
  const { scoped: items, extensions, prefs, route } = useHost()
  const [id, setId] = useRetained('views.mr', '')
  const [family, setFamily] = useRetained('views.family', '')
  const [q, setQ] = useRetained('views.q', '')
  const [layout, setLayout] = useRetained<'cards' | 'compact'>('views.layout', 'cards')
  const [stars, setStars] = useRetained('views.stars', false)
  const candidates = useMemo(
    () =>
      items
        .filter((r) => !id || r.id === id)
        .map((r) => ({ r, all: new Set(available(r, extensions).map((x) => x.id)) })),
    [items, id, extensions],
  )
  const cards = catalog
    .map((x) => ({
      x,
      offers: candidates
        .filter((o) => o.all.has(x.id))
        .map((o) => o.r)
        .sort((a, b) => {
          /** 选取优先展示该视图的样例，未指定顺序的记录排在后面。 */
          const rank = (r: Review) => (r.views?.includes(x.id) ? r.views.indexOf(x.id) : 100)
          return rank(a) - rank(b)
        }),
    }))
    .filter(
      ({ x, offers }) =>
        (!stars || prefs.stars.includes(x.id)) &&
        ((!id && !route.filters) || offers.length) &&
        match(q, x.name, x.id, x.family, x.question),
    )
  const visible = cards.filter((v) => !family || v.x.family === family)
  return (
    <main className="page gallery">
      <PageHead title="视图库" count={visible.length}>
        <Segmented
          label="图库排版"
          current={layout}
          select={setLayout}
          options={[
            ['cards', '实景'],
            ['compact', '紧凑'],
          ]}
        />
        <div className="query-field">
          <Search size={15} />
          <input
            type="search"
            placeholder="搜索名称或问题"
            aria-label="搜索视图库"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select
          label="视图库合并请求"
          value={id}
          onChange={setId}
          options={[
            ['', '全部合并请求'],
            ...items.map((r) => [r.id, reference(r) + ' ' + r.title] as [string, string]),
          ]}
        />
      </PageHead>
      <AppliedLabels />
      <div className="row spread wrap list-tools">
        <div className="row wrap chips" role="group" aria-label="视图类别">
          {['', ...families].map((f) => (
            <button className={cx(family === f && 'active')} key={f} onClick={() => setFamily(f)}>
              {f || '全部'} <b>{cards.filter((v) => !f || v.x.family === f).length}</b>
            </button>
          ))}
        </div>
        <Button kind={stars ? 'soft' : 'border'} aria-pressed={stars} onClick={() => setStars(!stars)}>
          <Star size={14} />
          收藏 {prefs.stars.length || ''}
        </Button>
      </div>
      {families.map((f) => {
        const views = visible.filter((o) => o.x.family === f)
        return views.length ? (
          <section key={f} className="gallery-section">
            <h2>{f}</h2>
            <div className="view-grid">
              {views.map(({ x, offers }) => (
                <ViewTile key={x.id} info={x} offers={offers} locked={!!id} visual={layout === 'cards'} />
              ))}
            </div>
          </section>
        ) : null
      })}
      {!visible.length && (
        <Empty label={stars ? '当前范围没有收藏的视图' : '没有匹配的视图'}>
          <Button
            onClick={() => {
              setFamily('')
              setId('')
              setQ('')
              setStars(false)
            }}
          >
            查看全部
          </Button>
        </Empty>
      )}
    </main>
  )
}
