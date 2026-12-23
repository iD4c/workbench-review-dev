import { useMemo } from 'react'
import { ArrowUpRight, ChevronRight, Search, Tags } from 'lucide-react'
import { counts, dominant, match, points, reference, verdicts } from '../core/engine'
import { labelGroups } from '../core/labels'
import type { Review } from '../core/types'
import { Bar, Button, cx, Empty, IconButton, Tag } from './atoms'
import { PageHead } from './library'
import { useHost, useRetained } from './host'

/** 用仓库和编号区分相同的合并请求编号。标签内可直接打开任意一条审阅。 */
function LinkedReview({ r, repo }: { r: Review; repo: boolean }) {
  const { open } = useHost()
  const rows = points(r)
  const status = rows.length ? verdicts[dominant(rows)] : { tone: 'muted', label: '尚未取样' }
  const label = r.repo + ' ' + reference(r) + ' · ' + r.title + ' · ' + status.label
  return (
    <button type="button" className="label-entry" title={label} aria-label={label} onClick={() => open(r)}>
      <i className={'dot ' + status.tone} />
      {repo && <span className="truncate">{r.repo.split('/').at(-1)}</span>}
      {reference(r)}
    </button>
  )
}

/** 汇总一组 MR 的采样，保留首要的标签筛选操作。各行可以包含同一份报告。 */
function LabelRow({ group, tag, items }: { group: string; tag: string; items: Review[] }) {
  const { setFilters } = useHost()
  const samples = items.flatMap((r) => points(r))
  const data = counts(samples)
  const problems = data.open + data.regressed
  const multiple = new Set(items.map((r) => r.repo)).size > 1
  const findings = items.reduce(
    (n, r) => n + (r.findings?.filter((f) => group !== '发现' || (f.kind || '记录') === tag).length || 0),
    0,
  )
  /** 打开独立筛选，避免旧的搜索条件意外排除这个标签下的样本。 */
  function filter() {
    setFilters({ [group]: [tag] }, 'reviews')
  }
  return (
    <div className="label-index-row" role="listitem">
      <div className="row">
        <Tag group={group} name={tag} onClick={filter} />
        <small>{items.length}</small>
      </div>
      <div className="row wrap member-list">
        {items.map((item) => (
          <LinkedReview key={item.id} r={item} repo={multiple} />
        ))}
      </div>
      <button
        type="button"
        className="label-findings"
        disabled={!findings}
        aria-label={'查看' + tag + '下的 ' + findings + ' 条发现'}
        onClick={() => setFilters({ [group]: [tag] }, 'findings')}
      >
        <b>{findings}</b>
        {findings > 0 && <ArrowUpRight size={12} />}
        <small> 条发现</small>
      </button>
      <div className="label-measure">
        {samples.length ? (
          <>
            <Bar data={data} />
            <small>
              {problems ? problems + ' 次偏差 · ' : ''}
              {samples.length} 次采样
            </small>
          </>
        ) : (
          <small>尚未取样</small>
        )}
      </div>
      <IconButton
        label={'查看' + tag + '下的 ' + items.length + ' 份审阅'}
        size={15}
        icon={ChevronRight}
        onClick={filter}
      />
    </div>
  )
}

/** 分类索引与筛选窗口读取同一套标签，切换维度不改变原报告。 */
export function Labels() {
  const { items, prefs, show } = useHost()
  const [selected, setSelected] = useRetained('labels.group', '')
  const [query, setQuery] = useRetained('labels.query', '')
  const groups = useMemo(() => labelGroups(items, prefs.labels), [items, prefs.labels])
  const current = groups.some((g) => g.group === selected) ? selected : ''
  const options = groups.map(({ group, rows }) => ({
    group,
    rows: rows.filter((r) => match(query, group, r.tag)),
  }))
  const results = options.filter((g) => !current || current === g.group)
  const count = results.reduce((sum, g) => sum + g.rows.length, 0)
  return (
    <main className="page label-index">
      <PageHead title="标签分类" count={count}>
        <div className="query-field">
          <Search size={15} />
          <input
            type="search"
            placeholder="查找标签或分类"
            aria-label="查找标签或分类"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button kind="border" onClick={() => show({ id: 'filters' })}>
          <Tags size={14} />
          组合筛选
          <ArrowUpRight size={13} />
        </Button>
      </PageHead>
      <div className="row wrap chips list-tools" role="group" aria-label="标签分类">
        <button
          type="button"
          className={cx(!current && 'active')}
          aria-pressed={!current}
          onClick={() => setSelected('')}
        >
          全部
        </button>
        {options.map((g) => (
          <button
            key={g.group}
            type="button"
            className={cx(current === g.group && 'active')}
            aria-pressed={current === g.group}
            onClick={() => setSelected(current === g.group ? '' : g.group)}
          >
            {g.group}
            <b>{g.rows.length}</b>
          </button>
        ))}
      </div>
      {results.map(
        ({ group, rows }) =>
          !!rows.length && (
            <section className="label-block" key={group} aria-label={group}>
              <div className="label-index-row label-header">
                <strong>{group}</strong>
                <span>合并请求</span>
                <span>审阅发现</span>
                <span title="同一份审阅可以属于多个标签，各行数量不应重复累加">采样结果</span>
              </div>
              <div role="list">
                {rows.map((row) => (
                  <LabelRow key={row.tag} {...row} group={group} />
                ))}
              </div>
            </section>
          ),
      )}
      {!count && (
        <Empty label={items.length ? '没有匹配的标签' : '暂无标签'}>
          {items.length ? (
            <Button
              onClick={() => {
                setQuery('')
                setSelected('')
              }}
            >
              显示全部
            </Button>
          ) : (
            <Button kind="border" onClick={() => show({ id: 'import' })}>
              导入记录
            </Button>
          )}
        </Empty>
      )}
    </main>
  )
}
