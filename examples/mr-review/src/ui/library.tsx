import { useMemo, useState } from 'react'
import {
  ArrowDownWideNarrow,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  FileCode2,
  FileUp,
  Workflow,
  Filter,
  MessageSquare,
  Search,
  X,
} from 'lucide-react'
import {
  accepts,
  check,
  counts,
  cursorFor,
  dominant,
  facets,
  match,
  needsAttention,
  pointKey,
  points,
  reference,
  revisionOf,
  toggleFilter,
  verdictOrder,
  verdicts,
} from '../core/engine'
import { diffStat } from '../core/diff'
import { indexLabels } from '../core/labels'
import type { Cursor, Filters, Review } from '../core/types'
import {
  Badge,
  Bar,
  Button,
  CheckBadge,
  cx,
  Empty,
  IconButton,
  Identifier,
  Outcome,
  Segmented,
  Select,
  Tag,
} from './atoms'
import { pendingRows } from './shell'
import type { ListScope } from './host'
import type { Preferences } from '../core/personal'
import { useHost, useRetained } from './host'
import { MiniPair, Result } from '../views/result'

/** 工作区标题。少数操作固定在标题右边。 */
export function PageHead({
  title,
  count,
  children,
}: {
  title: string
  count?: number
  children?: React.ReactNode
}) {
  return (
    <div className="page-head">
      <div className="row">
        <h1>{title}</h1>
        {count !== undefined && <span className="count">{count}</span>}
      </div>
      <div className="row wrap">{children}</div>
    </div>
  )
}
/** 收集标签维度和每个选项对应的报告数量。 */
export function filterOptions(reviews: Review[], labels: Record<string, string[]>) {
  const options = new Map<string, Map<string, number>>()
  for (const [group, tags] of indexLabels(reviews, labels)) {
    options.set(group, new Map([...tags].map(([tag, reports]) => [tag, reports.length])))
  }
  return options
}
/** 展示数量、应用按钮和主列表都依照同一批条件筛选。 */
export function inLibrary(r: Review, prefs: Preferences, only: ListScope, query: string, filters: Filters) {
  const labels = facets(r, prefs.labels[r.id])
  if (only === 'local' && !prefs.labels[r.id]?.length) return false
  if (
    only === 'attention' &&
    !points(r).some(
      (p) =>
        needsAttention(p.verdict) &&
        !prefs.checked.includes(
          pointKey({ review: r.id, revision: revisionOf(r), scene: p.scene.id, step: p.frame.index }),
        ),
    )
  )
    return false
  return (
    accepts(labels, filters) &&
    match(
      query,
      r.repo,
      reference(r),
      r.title,
      r.summary,
      Object.values(labels),
      r.findings?.map((f) => [f.title, f.body]),
      r.scenes.map((s) => [s.label, s.tags]),
    )
  )
}
/** 允许跨分类组合筛选。 */
export function FilterForm({ filter, change }: { filter: Filters; change: (f: Filters) => void }) {
  const { items, prefs } = useHost()
  const options = filterOptions(items, prefs.labels)
  return (
    <div className="filter-form">
      {[...options].map(([group, choices]) => (
        <div key={group}>
          <h3>{group}</h3>
          <div className="row wrap">
            {[...choices].map(([v, n]) => {
              const yes = !!filter[group]?.includes(v)
              return (
                <button
                  key={v}
                  className={cx('filter-option', yes && 'on')}
                  aria-pressed={yes}
                  onClick={() => change(toggleFilter(filter, group, v))}
                >
                  {yes && <Check size={13} />}
                  {v}
                  <small>{n}</small>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
/** 按标签名跳到同一批审阅。 */
export function ReviewTags({ review: r, short = false }: { review: Review; short?: boolean }) {
  const { prefs, setFilters, route, filters } = useHost()
  const groups = facets(r, prefs.labels[r.id])
  const list = Object.entries(groups).filter(
    ([group]) =>
      !['状态', '仓库', '证据', '发现'].includes(group) &&
      (!short || ['领域', '主题', '我的标签'].includes(group)),
  )
  return (
    <div className="tags">
      {list.flatMap(([group, tags]) =>
        tags.map((tag) => (
          <Tag
            key={JSON.stringify([group, tag])}
            name={tag}
            group={group}
            active={route.page === 'reviews' && filters[group]?.includes(tag)}
            onClick={() => {
              setFilters(toggleFilter(route.page === 'reviews' ? filters : {}, group, tag), 'reviews')
            }}
          />
        )),
      )}
    </div>
  )
}
/** 统一显示正在生效的条件，同名标签保留所属组，可以逐个移除。 */
export function AppliedLabels({ reset }: { reset?: () => void }) {
  const { filters, setFilters } = useHost()
  if (!Object.keys(filters).length) return null
  return (
    <div className="row wrap filters" role="group" aria-label="当前标签筛选">
      {Object.entries(filters).flatMap(([group, tags]) =>
        tags.map((tag) => (
          <button
            key={JSON.stringify([group, tag])}
            type="button"
            className="applied-label"
            aria-label={'移除筛选 ' + group + ' · ' + tag}
            onClick={() => setFilters(toggleFilter(filters, group, tag))}
          >
            <small>{group}</small>
            <span>{tag}</span>
            <X size={12} />
          </button>
        )),
      )}
      <Button compact onClick={reset ?? (() => setFilters({}))}>
        清除全部
      </Button>
    </div>
  )
}
/** 预览直接复用审阅页的正式渲染器，不制作另一份缩略报告。 */
function Preview({ review: r }: { review: Review }) {
  const { open } = useHost()
  const start = cursorFor(r)
  const scene = r.scenes.find((q) => q.id === start.scene)
  const [step, setStep] = useState(start.step)
  const [v, setVersion] = useState(start.right)
  const version = r.versions.find((q) => q.id === v)!
  const f = scene?.frames[step]
  const stat = diffStat(r.patch)
  const pos = { ...start, step, right: v, left: start.left === v ? start.right : start.left }
  return (
    <aside className="peek">
      <div className="peek-title">
        <Identifier review={r} />
        <Button compact onClick={() => open(r, pos)}>
          打开审阅 <ArrowRight size={14} />
        </Button>
      </div>
      <h2>{r.title}</h2>
      <div className="peek-meta">
        <Outcome review={r} />
        {stat.files > 0 && (
          <>
            <span>{stat.files} 个文件</span>
            <span className="added">+{stat.added}</span>
            <span className="removed">−{stat.removed}</span>
          </>
        )}
      </div>
      {r.summary && <p>{r.summary}</p>}
      {scene && f ? (
        <div className="peek-box">
          <div className="row spread">
            <span className="truncate" title={scene.label}>
              {scene.label}
            </span>
            <Select
              label="预览版本"
              value={v}
              options={r.versions.map((o) => [o.id, o.label])}
              onChange={setVersion}
            />
          </div>
          <Result {...{ review: r, scene, frame: f, version, compact: true }} />
          <div className="peek-step">
            <CheckBadge state={check(f, v)} />
            <div className="row">
              <IconButton
                label="预览上一步"
                icon={ChevronLeft}
                size={14}
                onClick={() => setStep(step - 1)}
                disabled={step === 0}
              />
              <span>
                {step + 1} / {scene.frames.length}
              </span>
              <IconButton
                label="预览下一步"
                icon={ChevronRight}
                size={14}
                onClick={() => setStep(step + 1)}
                disabled={step === scene.frames.length - 1}
              />
            </div>
          </div>
          <div className="peek-caption">{f.label}</div>
        </div>
      ) : (
        <Button kind="border" onClick={() => open(r, start)}>
          <FileCode2 size={16} />
          {r.patch ? '查看补丁' : '查看证据'}
        </Button>
      )}
    </aside>
  )
}
/** 检索表头、标签和场景，并在列表内切换预览。 */
export function Library() {
  const { items, open, prefs, filters, setFilters, show, query, setQuery, only, setOnly } = useHost()
  const [sort, setSort] = useRetained('list.sort', 'date')
  const [preview, setPreview] = useRetained('list.preview', '')
  const data = useMemo(
    () =>
      items.map((r) => {
        const rows = points(r)
        return { r, counts: counts(rows), rows, level: verdictOrder.indexOf(dominant(rows)) }
      }),
    [items],
  )
  const found = data
    .filter(({ r }) => inLibrary(r, prefs, only, query, filters))
    .sort((a, b) =>
      sort === 'issue'
        ? a.level - b.level
        : sort === 'size'
          ? b.rows.length - a.rows.length
          : (b.r.date || '').localeCompare(a.r.date || '') || Number(b.r.number || 0) - Number(a.r.number || 0),
    )
  const item = found.find((x) => x.r.id === preview) ?? found[0]
  const facetsChosen = Object.entries(filters).flatMap(([g, tags]) => tags.map((t) => [g, t] as const))
  /** 恢复完整列表，保留用户选择的排序方式。 */
  function reset() {
    setFilters({})
    setQuery('')
    setOnly('all')
  }
  return (
    <main className="library page">
      <PageHead title="合并请求" count={found.length}>
        <div className="query-field">
          <Search size={15} />
          <input
            type="search"
            value={query}
            placeholder="搜索编号、场景或标签"
            aria-label="筛选合并请求"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button kind={facetsChosen.length ? 'soft' : 'border'} onClick={() => show({ id: 'filters' })}>
          <Filter size={14} />
          标签筛选{facetsChosen.length ? ' · ' + facetsChosen.length : ''}
        </Button>
      </PageHead>
      <div className="row spread list-tools">
        <Segmented
          label="列表范围"
          options={[
            ['all', '全部'],
            ['attention', '尚未复核'],
            ['local', '我的标签'],
          ]}
          current={only}
          select={setOnly}
        />
        <div className="row">
          <ArrowDownWideNarrow size={15} />
          <Select
            value={sort}
            options={[
              ['date', '提交时间'],
              ['issue', '优先看偏差'],
              ['size', '采样数量'],
            ]}
            label="列表排序"
            onChange={setSort}
          />
        </div>
      </div>
      <AppliedLabels reset={reset} />
      {found.length > 0 ? (
        <div className="library-split">
          <div className="mr-table-wrap">
            <div className="mr-table" role="list">
              <div className="mr-row table-head">
                <span>仓库与改动</span>
                <span>核对结果</span>
                <span>实测范围</span>
                <span />
              </div>
              {found.map(({ r, counts: total, rows }) => (
                <div
                  key={r.id}
                  role="listitem"
                  className={cx('mr-row', item?.r === r && 'previewing')}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button:not(.peek-icon)')) return
                    const box = e.currentTarget.closest('.library-split')
                    if (box?.querySelector<HTMLElement>('.peek')?.offsetWidth) setPreview(r.id)
                    else open(r)
                  }}
                >
                  <div className="mr-name">
                    <div className="row">
                      <Identifier review={r} />
                      <time>{r.date?.replaceAll('-', '.')}</time>
                      {r.structure && (
                        <button
                          className="map-entry"
                          title={'查看 ' + r.title + ' 的类图与数据流'}
                          onClick={() => open(r, { view: 'structure' })}
                        >
                          <Workflow size={13} />
                          看逻辑
                        </button>
                      )}
                    </div>
                    <button className="row-title" onClick={() => open(r)}>
                      {r.title}
                    </button>
                    <ReviewTags review={r} short />
                  </div>
                  <div className="outcome">
                    <Outcome review={r} />
                    <Bar data={total} />
                    {!!rows.length && (
                      <small>
                        {total.open + total.regressed
                          ? total.open + total.regressed + ' 次偏差'
                          : total.fixed + total.same + ' 次符合'}
                        {total.changed + total.observe ? ' · ' + (total.changed + total.observe) + ' 次观察' : ''}
                      </small>
                    )}
                  </div>
                  <div className="table-count">
                    <span>
                      <b>{r.scenes.length}</b> 个场景
                    </span>
                    <span>{rows.length} 次采样</span>
                  </div>
                  <IconButton className="peek-icon" icon={ChevronRight} label={'预览或打开 ' + r.title} />
                </div>
              ))}
            </div>
            <div className="legend">
              {verdictOrder
                .filter((k) => found.some((q) => q.counts[k] > 0))
                .map((k) => (
                  <span key={k}>
                    <i className={'dot ' + verdicts[k].tone} />
                    {verdicts[k].label}
                  </span>
                ))}
            </div>
          </div>
          {item && <Preview key={item.r.id} review={item.r} />}
        </div>
      ) : (
        <Empty label={items.length ? '没有匹配的合并请求' : '还没有载入审阅记录'}>
          {items.length ? (
            <Button kind="border" onClick={reset}>
              清除筛选
            </Button>
          ) : (
            <Button kind="solid" onClick={() => show({ id: 'import' })}>
              <FileUp size={16} />
              导入记录
            </Button>
          )}
        </Empty>
      )}
    </main>
  )
}
/** 合并多份报告的异常清单，定位到实际版本、场景及步骤。 */
export function Queue() {
  const { scoped: items, prefs, setPrefs, open, show } = useHost()
  const [filter, setFilter] = useRetained<'unread' | 'read' | 'all'>('queue.filter', 'unread')
  const [report, setReport] = useRetained('queue.report', '')
  const [reason, setReason] = useRetained('queue.reason', '')
  const rows = pendingRows(items, prefs.checked)
  const selected = rows.filter(
    (row) =>
      (!report || row.review.id === report) &&
      (!reason || row.verdict === reason) &&
      (filter === 'all' || (row.seen ? filter === 'read' : filter === 'unread')),
  )
  return (
    <main className="page">
      <PageHead title="待复核" count={selected.length}>
        <Segmented
          label="阅读状态"
          current={filter}
          select={setFilter}
          options={[
            ['unread', '未看'],
            ['read', '已看'],
            ['all', '全部'],
          ]}
        />
      </PageHead>
      <AppliedLabels />
      <div className="row wrap list-tools">
        <Select
          label="按报告筛选"
          value={report}
          onChange={setReport}
          options={[
            ['', '全部合并请求'],
            ...items.map((r) => [r.id, reference(r) + ' ' + r.title] as [string, string]),
          ]}
        />
        <Select
          label="按结果筛选"
          value={reason}
          onChange={setReason}
          options={[
            ['', '全部结果'],
            ...verdictOrder.filter(needsAttention).map((k) => [k, verdicts[k].label] as [string, string]),
          ]}
        />
        <span className="subtle end">按取样时刻排列，同一问题可出现多次。</span>
      </div>
      {!selected.length ? (
        <Empty icon={CircleCheck} label="当前没有待复核的时刻">
          <Button
            onClick={() => {
              setFilter('all')
              setReport('')
              setReason('')
            }}
          >
            查看全部
          </Button>
        </Empty>
      ) : (
        <div className="queue">
          {selected.map(({ review: r, scene: s, frame: f, key, verdict: v, seen }) => {
            const pos: Cursor = cursorFor(r, { scene: s.id, step: f.index, view: 'compare', mode: 'versions' })
            return (
              <div key={key} className={cx('queue-row', seen && 'seen')}>
                <button
                  title={seen ? '标为未看' : '标为已看'}
                  aria-label={(seen ? '标为未看' : '标为已看') + ' ' + s.label + ' ' + f.label}
                  aria-pressed={seen}
                  className="tick"
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      checked: seen ? p.checked.filter((k) => k !== key) : [...p.checked, key],
                    }))
                  }
                >
                  {seen && <Check size={13} />}
                </button>
                <div>
                  <div className="row wrap">
                    <Identifier review={r} />
                    <Badge state={v} />
                  </div>
                  <button className="row-title" onClick={() => open(r, pos)}>
                    {s.label} <small>· {f.label}</small>
                  </button>
                </div>
                <MiniPair frame={f} left={pos.left} right={pos.right} />
                <div className="row">
                  <IconButton
                    icon={MessageSquare}
                    label={'批注 ' + s.label}
                    onClick={() => show({ id: 'annotate', position: pos })}
                  />
                  <Button kind="border" onClick={() => open(r, pos)}>
                    复核
                    <ArrowRight size={13} />
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </main>
  )
}
