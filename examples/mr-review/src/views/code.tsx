import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Code2,
  Download,
  FileCode2,
  FileText,
  GitCommitHorizontal,
  MessageSquarePlus,
  Search,
} from 'lucide-react'
import { counts, locateSource, points, reference, sameRevision, verdictOrder, verdicts } from '../core/engine'
import { parsePatch, sideBySide } from '../core/diff'
import type { DiffLine } from '../core/diff'
import type { Review, Source, Suite } from '../core/types'
import { Bar, Blank, Button, cx, download, Empty, IconButton, Segmented, Select } from '../ui/atoms'
import { useReport } from '../ui/host'

/** 按文件定位补丁行。删去的行属于左边的版本。 */
export function Patch() {
  const { review: r, cursor: c, select, show, prefs } = useReport()
  const files = useMemo(() => parsePatch(r.patch || ''), [r.patch])
  const [layout, setLayout] = useState<'unified' | 'split'>('unified')
  const [filter, setFilter] = useState('')
  const [wrap, setWrap] = useState(true)
  const f = files.find((x) => x.path === c.file) ?? files[0]
  const file = f?.path
  const rows = useMemo(() => sideBySide(f?.lines ?? []), [f])
  const anchor = useRef<HTMLTableCellElement>(null)
  useEffect(() => {
    if (c.line) anchor.current?.scrollIntoView({ block: 'center', inline: 'nearest' })
  }, [file, c.line, c.side, layout])
  if (!f) return <Empty label="没有可阅读的代码改动" />
  const notes = prefs.notes.filter((n) => sameRevision(r, n.position) && n.position.file === f.path)
  const related = r.sources.filter((s) => s.path === f.path)
  const symbol = r.structure?.nodes.find((n) => related.some((s) => s.id === n.source || s.id === n.beforeSource))
  const visible = files.filter((x) => x.path.toLowerCase().includes(filter.toLowerCase()))
  const pair = r.versions.slice(0, 2)
  /** 定位行号也作为后续添加批注的位置。 */
  function choose(path: string) {
    select({ file: path, line: undefined, side: undefined, source: undefined })
  }
  /** 区分双列相同行号、单列替换块和片段标题。 */
  function cell(l: DiffLine | undefined, side?: 'left' | 'right') {
    if (!l) return <td className="pad-line" />
    const unifiedContext = !side && l.kind === 'context'
    const useOld =
      side === 'left' ||
      l.kind === 'remove' ||
      (unifiedContext && c.side === 'left' && c.line === l.old && c.file === file)
    const n = useOld ? l.old : l.next
    const here = n !== undefined && n === c.line && !!(c.side === 'left') === useOld && file === c.file
    const position = { ...c, file: f!.path, line: n, side: useOld ? ('left' as const) : ('right' as const) }
    const v = useOld ? pair[0] : pair[1]
    const annotated = notes.some((x) =>
      unifiedContext
        ? x.position.line === (x.position.side === 'left' ? l.old : l.next)
        : x.position.line === n && (x.position.side === 'left') === useOld,
    )
    if (n === undefined)
      return (
        <td colSpan={layout === 'split' ? 2 : 1} className={'diff-wide ' + l.kind}>
          <code>{l.text}</code>
        </td>
      )
    const prefix = l.kind === 'add' ? '+' : l.kind === 'remove' ? '−' : ' '
    return (
      <td className={cx('diff-line', l.kind, here && 'line-picked')} ref={here ? anchor : null}>
        <div className="line-row">
          <button
            type="button"
            className="line-index"
            aria-label={v?.label + ' 第 ' + n + ' 行'}
            title="定位此行"
            onClick={() => select(position, true)}
          >
            {side ? (
              <span>{n}</span>
            ) : (
              <>
                <span>{l.old}</span>
                <span>{l.next}</span>
              </>
            )}
          </button>
          <button
            className={cx('line-add', annotated && 'has-note')}
            onClick={() => show({ id: 'annotate', position, quote: l.text })}
            title={annotated ? '此行有批注，添加另一条' : '添加行批注'}
            aria-label={'批注 ' + v?.label + ' 第 ' + n + ' 行'}
          >
            <MessageSquarePlus size={13} />
          </button>
          <span className="prefix">{prefix}</span>
          <code>{l.text || ' '}</code>
        </div>
      </td>
    )
  }
  return (
    <section className="patch">
      <div className="row spread wrap control-row">
        <div className="row">
          <strong>{files.length} 个文件</strong>
          <span className="added">+{files.reduce((n, x) => n + x.added, 0)}</span>
          <span className="removed">−{files.reduce((n, x) => n + x.removed, 0)}</span>
          <code className="hashes">
            {r.base?.slice(0, 8)} <ArrowRight size={13} /> {r.head?.slice(0, 8)}
          </code>
        </div>
        <div className="row">
          <Button compact kind={wrap ? 'soft' : 'plain'} aria-pressed={wrap} onClick={() => setWrap(!wrap)}>
            {wrap && <Check size={13} />}自动换行
          </Button>
          <Segmented
            label="差异排版"
            current={layout}
            select={setLayout}
            options={[
              ['unified', '合并'],
              ['split', '并排'],
            ]}
          />
          <IconButton icon={Download} label="下载补丁" onClick={() => download(r.id + '.diff', r.patch! + '\n')} />
        </div>
      </div>
      <div className="patch-grid">
        <div className="file-tree">
          <div className="query-field">
            <Search size={14} />
            <input
              type="search"
              placeholder="查找文件"
              aria-label="查找文件"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          <div className="file-list">
            {visible.map((x) => (
              <button
                aria-current={x === f ? 'true' : undefined}
                key={x.path}
                title={x.path}
                onClick={() => choose(x.path)}
              >
                <FileCode2 size={14} />
                <span>
                  {x.path.split('/').at(-1)}
                  <small>{x.path.slice(0, x.path.lastIndexOf('/') + 1)}</small>
                </span>
                <span>
                  <b className="added">+{x.added}</b>
                  <b className="removed">−{x.removed}</b>
                </span>
              </button>
            ))}
            {!visible.length && <span className="subtle">未找到此文件</span>}
          </div>
        </div>
        <div className="patch-main">
          <Select
            className="file-picker"
            label="选择变更文件"
            value={f.path}
            options={files.map((x) => [x.path, x.path])}
            onChange={choose}
          />
          <div className="row spread file-heading">
            <code>
              {f.from && f.from !== f.path ? f.from + ' → ' : ''}
              {f.path}
            </code>
            {symbol && (
              <Button compact onClick={() => select({ view: 'structure', symbol: symbol.id })}>
                查看类图 <ChevronRight size={13} />
              </Button>
            )}
            {related.length > 0 && (
              <Button compact onClick={() => select({ view: 'C05', source: related[0]!.id })}>
                读注解 <ChevronRight size={13} />
              </Button>
            )}
          </div>
          <div className={cx('diff-scroll', wrap && 'wrap-lines')}>
            <table className={cx('diff', layout === 'split' && 'split')} aria-label={f.path + ' 补丁'}>
              {layout === 'split' && (
                <thead>
                  <tr>
                    {pair.map((v) => (
                      <th key={v.id}>
                        {v.label} · {v.sha?.slice(0, 8)}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {layout === 'split'
                  ? rows.map((row, i) => (
                      <tr key={i}>
                        {row.wide ? (
                          cell(row.wide)
                        ) : (
                          <>
                            {cell(row.left, 'left')}
                            {cell(row.right, 'right')}
                          </>
                        )}
                      </tr>
                    ))
                  : f.lines.map((l, i) => <tr key={i}>{cell(l)}</tr>)}
              </tbody>
            </table>
            {!f.lines.length && <Empty label={f.binary ? '二进制文件' : '仅文件名或模式有变化'} />}
          </div>
          {notes.length > 0 && (
            <div className="line-notes">
              {notes.map((n) => (
                <Button key={n.id} onClick={() => show({ id: 'annotate', note: n, position: n.position })}>
                  <code>L{n.position.line}</code>
                  {n.body}
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
/** 识别当前版本下可跳转的补丁行，防止源码外的行号误高亮。 */
function findInPatch(r: Review, s: Source) {
  const f = parsePatch(r.patch || '').find((f) => f.path === s.path)
  const before = s.version === r.versions[0]?.id
  if (s.version && !before && s.version !== r.versions[1]?.id) return undefined
  /** 按当前查阅的版本取变更前或变更后的行号。 */
  const get = (line: DiffLine) => (before ? line.old : line.next)
  if (!f) return undefined
  const located =
    f.lines.map(get).find((n) => n !== undefined && s.focus?.includes(n)) ??
    f.lines.map(get).find((n) => n !== undefined && n >= s.start && n <= (s.end || s.start))
  return { file: f.path, line: located, side: before ? ('left' as const) : ('right' as const) }
}
/** 只展示记录指向的源码片段。来源跨文件时，用户可按解释切换。 */
export function SourceView() {
  const { cursor: c, review: r, select, show } = useReport()
  const scene = r.scenes.find((x) => x.id === c.scene)
  const s =
    r.sources.find((x) => x.id === c.source) ?? locateSource(r, scene, scene?.frames[c.step]) ?? r.sources[0]
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (c.line && c.file === s?.path) row.current?.scrollIntoView({ block: 'nearest' })
  }, [c.line, c.file, s?.path])
  if (!s) return <Empty label="这份报告没有附源码片段" />
  const linked = points(r).filter((p) => (p.frame.source || p.scene.source) === s.id)
  const version = r.versions.find((v) => v.id === s.version) ?? r.versions[1]!
  const patch = findInPatch(r, s)
  return (
    <div className="sources">
      <div className="row spread wrap control-row">
        <Select
          value={s.id}
          label="选择源码区间"
          options={r.sources.map((p, i) => [
            p.id,
            i + 1 + ' · ' + p.path.split('/').at(-1) + '  L' + p.start + (p.end ? '–' + p.end : ''),
          ])}
          onChange={(source) => select({ source, line: undefined, file: undefined })}
        />
        {patch && (
          <Button kind="border" onClick={() => select({ view: 'C02', ...patch })}>
            <Code2 size={15} />
            查看文件改动
          </Button>
        )}
      </div>
      <div className="row wrap path">
        <code>{s.path}</code>
        <span className="subtle">
          {version.label} · {version.sha?.slice(0, 8)}
        </span>
      </div>
      {s.note && (
        <div className="source-note">
          <FileText size={16} />
          <span>{s.note}</span>
        </div>
      )}
      {s.code ? (
        <div className="snippet">
          {s.code.split(/\r?\n/).map((text, i) => {
            const line = s.start + i,
              here = c.file === s.path && line === c.line
            const position = {
              ...c,
              file: s.path,
              source: s.id,
              line,
              side: version.id === r.versions[0]?.id ? ('left' as const) : ('right' as const),
            }
            return (
              <div
                key={line}
                ref={here ? row : null}
                className={cx('line-row', s.focus?.includes(line) && 'focus-line', here && 'line-picked')}
              >
                <button className="line-index" title="定位此行" onClick={() => select(position, true)}>
                  <span>{line}</span>
                </button>
                <button
                  title="添加行批注"
                  className="line-add"
                  aria-label={'批注第 ' + line + ' 行'}
                  onClick={() => show({ id: 'annotate', position, quote: text })}
                >
                  <MessageSquarePlus size={13} />
                </button>
                <code>{text || ' '}</code>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="subtle">此记录只标明了行号，未附源码。</div>
      )}
      {linked.length > 0 && (
        <>
          <h3 className="block-title">
            关联采样 <span className="count">{linked.length}</span>
          </h3>
          <div className="row wrap">
            {r.scenes.map((sc) => {
              const found = linked.filter((p) => p.scene === sc)
              return found.length ? (
                <Button
                  key={sc.id}
                  kind="border"
                  onClick={() =>
                    select({
                      scene: sc.id,
                      step: found[0]!.frame.index,
                      view: 'compare',
                      mode: 'versions',
                      source: undefined,
                      file: undefined,
                      line: undefined,
                    })
                  }
                >
                  {sc.label} <ArrowUpRight size={13} />
                </Button>
              ) : null
            })}
          </div>
        </>
      )}
    </div>
  )
}
/** 上游测试按原有套件分别列出，同一断言不会跨套件累加。 */
function suiteResult(value: Suite[string]) {
  if (typeof value === 'string') return value
  if (!value || typeof value.pass !== 'number' || typeof value.total !== 'number') return <Blank />
  return (
    <span className={value.pass === value.total ? 'added' : 'removed'}>
      <b>{value.pass}</b> / {value.total}
    </span>
  )
}
/** 汇总审阅依据、方法、原始分母和可下载文件。 */
export function Evidence() {
  const { review: r, select, show } = useReport()
  const rows = points(r),
    n = counts(rows)
  return (
    <section className="evidence">
      <div className="control-row row wrap spread">
        <h3>
          {r.repo} · {reference(r)}
        </h3>
        <div className="row">
          <Button kind="border" onClick={() => show({ id: 'export' })}>
            <Download size={15} />
            导出材料
          </Button>
          {r.url && (
            <a className="btn border" target="_blank" rel="noreferrer" href={r.url}>
              原始请求 <ArrowUpRight size={15} />
            </a>
          )}
        </div>
      </div>
      <div className="versions-grid">
        {r.versions.map((v) => (
          <div key={v.id}>
            <span>
              <GitCommitHorizontal size={15} />
              {v.label}
            </span>
            <code>{v.sha || '本地记录'}</code>
            {v.note && <small>{v.note}</small>}
          </div>
        ))}
      </div>
      {r.method && <p className="method">{r.method}</p>}
      {r.notes?.map((t, i) => (
        <p className="method" key={i}>
          {t}
        </p>
      ))}
      {r.warnings.map((t, i) => (
        <p className="warning" key={i}>
          {t}
        </p>
      ))}
      {r.tests.length > 0 && (
        <>
          <h3 className="block-title">测试执行</h3>
          <div className="table-shell">
            <table className="table">
              <thead>
                <tr>
                  <th>测试范围</th>
                  {r.versions.map((v) => (
                    <th key={v.id}>{v.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.tests.map((t, i) => (
                  <tr key={i}>
                    <td>
                      <b>{t.label}</b>
                      {t.note && <small>{t.note}</small>}
                    </td>
                    {r.versions.map((v) => (
                      <td key={v.id}>{suiteResult(t[v.id])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="footnote">通过数 / 执行数。横杠表示没有记录，不同套件可能包含同一条断言。</p>
        </>
      )}
      {rows.length > 0 && (
        <>
          <div className="row spread block-title">
            <h3>
              行为采样 · {r.scenes.length} 个场景，{rows.length} 个时刻
            </h3>
            <Button
              compact
              onClick={() => select({ view: 'C07', left: r.versions[0]!.id, right: r.versions[1]!.id })}
            >
              查看矩阵 <ChevronRight size={14} />
            </Button>
          </div>
          <Bar data={n} />
          <div className="legend">
            {verdictOrder.map((k) =>
              n[k] ? (
                <span key={k}>
                  <i className={'dot ' + verdicts[k].tone} />
                  {verdicts[k].label} <b>{n[k]}</b>
                </span>
              ) : null,
            )}
          </div>
        </>
      )}
      {r.sources.length > 0 && (
        <>
          <h3 className="block-title">源码依据</h3>
          <div className="source-list">
            {r.sources.map((s) => (
              <button
                key={s.id}
                onClick={() => select({ view: 'C05', source: s.id, line: undefined, file: undefined })}
              >
                <FileCode2 size={16} />
                <span>
                  <code>
                    {s.path} · L{s.start}
                    {s.end ? '–' + s.end : ''}
                  </code>
                  {s.note && <small>{s.note}</small>}
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </>
      )}
      {r.downloads?.length ? (
        <div className="row wrap downloads">
          {r.downloads.map((file, i) => (
            <Button kind="border" key={i} onClick={() => download(file.filename, file.content)}>
              <Download size={14} />
              {file.label}
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  )
}
