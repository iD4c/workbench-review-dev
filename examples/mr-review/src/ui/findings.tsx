import { useEffect, useRef } from 'react'
import { ArrowUpRight, Clipboard, Code2, MessageSquarePlus, ScanEye, Workflow } from 'lucide-react'
import { match, reference, verdicts } from '../core/engine'
import { anchorPosition, category, findingText } from '../core/findings'
import { acceptsFinding } from '../core/labels'
import { Badge, Button, cx, Empty, IconButton, Identifier, Select } from './atoms'
import type { Finding, Review } from '../core/types'
import { useHost, useRetained } from './host'
import { copyText } from './shell'
import { AppliedLabels, PageHead } from './library'
import { Search } from 'lucide-react'

/** 按结论组织不同采样，保持每一条都能返回具体证据。 */
function FindingRow({ review: r, finding: f, global }: { review: Review; finding: Finding; global: boolean }) {
  const { open, show, notify } = useHost()
  const first = anchorPosition(r, f.anchors?.[0])
  const flow = r.structure?.flows.find((path) => f.anchors?.some((a) => a.scene === path.scene))
  const color = category(f.kind)
  const sources = f.sources?.flatMap((id) => r.sources.filter((s) => s.id === id)) ?? []
  /** 复制前只生成本条文字和原始引用，不附本机阅读状态。 */
  function copy() {
    const value = findingText(r, f)
    copyText(
      value,
      () => notify('已复制这条发现'),
      () => show({ id: 'copy', value, label: '审阅发现' }),
    )
  }
  return (
    <article className={'finding ' + verdicts[color].tone}>
      <div className="row spread wrap">
        <div className="row wrap">
          <Badge state={color} label={f.kind} />
          {global && (
            <button onClick={() => open(r, { view: 'findings' })}>
              <Identifier review={r} />
            </button>
          )}
        </div>
        <div className="row">
          <IconButton label={'复制发现 ' + f.title} icon={Clipboard} onClick={copy} />
          <IconButton
            label={'批注发现 ' + f.title}
            icon={MessageSquarePlus}
            onClick={() => show({ id: 'annotate', position: first, quote: f.title })}
          />
        </div>
      </div>
      <button className="finding-title" onClick={() => open(r, first)}>
        {f.title} <ArrowUpRight size={14} />
      </button>
      {f.body && <p>{f.body}</p>}
      {f.advice && (
        <p className="advice">
          <b>建议</b>
          {f.advice}
        </p>
      )}
      <div className="row wrap finding-anchors">
        {flow && (
          <Button compact kind="border" onClick={() => open(r, { ...first, view: 'structure', flow: flow.id })}>
            <Workflow size={14} />
            查看数据流
          </Button>
        )}
        {f.anchors?.map((a, i) => {
          const s = r.scenes.find((x) => x.id === a.scene)
          return (
            <Button
              kind={i === 0 ? 'soft' : 'border'}
              compact
              key={i}
              title={s?.label + ' · ' + s?.frames[(a.step || 1) - 1]?.label}
              onClick={() => open(r, anchorPosition(r, a))}
            >
              {i === 0 && <ScanEye size={14} />}
              {a.label || s?.label || a.scene}
            </Button>
          )
        })}
      </div>
      {sources.length > 0 && (
        <div className="row wrap finding-code">
          <Code2 size={15} />
          {sources.map((s) => (
            <button
              title={s.path + ' · ' + s.note}
              key={s.id}
              onClick={() =>
                open(r, { ...first, view: 'C05', source: s.id, file: s.path, line: s.focus?.[0] || s.start })
              }
            >
              {s.path.split('/').at(-1)} · L{s.start}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}
/** 全局支持按主题、分类和 MR 查找。报告内部只显示当前一条的归纳结果。 */
export function Findings({ review }: { review?: Review }) {
  const { scoped: items, filters, route } = useHost()
  const position = review ? route.position?.finding : undefined
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (position)
      container.current
        ?.querySelectorAll<HTMLElement>('.finding')
        [position - 1]?.scrollIntoView({ block: 'center' })
  }, [position])
  const [id, setId] = useRetained('findings.report', '')
  const [kind, setKind] = useRetained('findings.kind', '')
  const [q, setQ] = useRetained('findings.query', '')
  const reports = review ? [review] : items.filter((r) => r.findings?.length)
  const rows = reports
    .flatMap((r) => (r.findings || []).map((f, i) => ({ r, f, i })))
    .filter(({ f }) => !!review || acceptsFinding(f, filters))
  const enabled = review ? '' : id
  const filter = review ? '' : kind
  const all = rows.filter(
    ({ r, f }) =>
      (!enabled || enabled === r.id) &&
      (!!review || match(q, r.title, reference(r), r.repo, f.title, f.body, f.advice, f.kind)),
  )
  const kinds = [...new Set(rows.map((o) => o.f.kind || '记录'))]
  const result = all.filter(({ f }) => !filter || f.kind === filter)
  const content = (
    <>
      {!review && (
        <div className="row wrap chips list-tools">
          {['', ...kinds].map((v) => (
            <button
              key={v}
              className={cx(filter === v && 'active')}
              aria-pressed={filter === v}
              onClick={() => setKind(v)}
            >
              {v && <i className={'dot ' + verdicts[category(v)].tone} />}
              {v || '全部'} <b>{all.filter((o) => !v || o.f.kind === v).length}</b>
            </button>
          ))}
        </div>
      )}
      {result.length ? (
        <div className="findings" ref={container}>
          {result.map(({ r, f, i }) => (
            <FindingRow key={r.id + ':' + i} review={r} finding={f} global={!review} />
          ))}
        </div>
      ) : (
        <Empty label="没有符合条件的审阅发现">
          {!review && (
            <Button
              kind="border"
              onClick={() => {
                setKind('')
                setId('')
                setQ('')
              }}
            >
              清空条件
            </Button>
          )}
        </Empty>
      )}
    </>
  )
  return review ? (
    <div className="report-findings">{content}</div>
  ) : (
    <main className="page">
      <PageHead title="审阅发现" count={result.length}>
        <div className="query-field">
          <Search size={15} />
          <input
            type="search"
            placeholder="搜索问题或建议"
            aria-label="搜索审阅发现"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select
          value={id}
          label="筛选发现所属请求"
          onChange={setId}
          options={[
            ['', '全部合并请求'],
            ...reports.map((r) => [r.id, reference(r) + ' ' + r.title] as [string, string]),
          ]}
        />
      </PageHead>
      <AppliedLabels />
      {content}
    </main>
  )
}
