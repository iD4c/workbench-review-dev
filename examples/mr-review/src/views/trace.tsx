import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, Timer } from 'lucide-react'
import type { Call, TraceRun } from '../core/types'
import { aggregateStacks, callTree, packTracks } from '../core/trace'
import { plain } from '../core/engine'
import { Button, cx, Empty, Fields, Segmented, Select } from '../ui/atoms'
import { useReport } from '../ui/host'
import { Arrow, fmt, Hit, palette, Plot, shorten } from './plot'

interface TraceProps {
  run: TraceRun
  unit: string
  choose: (id: string) => void
  focus: Call
}
/** 单一时钟的区间、入参和出参，在所有轨迹图下方都能读取。 */
function Readout({ focus: c, unit }: TraceProps) {
  return (
    <div className="trace-read">
      <div className="row wrap">
        <Timer size={16} />
        <strong>{c.label}</strong>
        <code>
          {fmt(c.start)} → {fmt(c.end)} {unit}
        </code>
        <b>
          {fmt(c.end - c.start)} {unit}
        </b>
      </div>
      <Fields
        data={{
          ...(c.input !== undefined ? { 输入: c.input } : {}),
          ...(c.argument !== undefined ? { 实参: c.argument } : {}),
          ...(c.output !== undefined ? { 输出: c.output } : {}),
        }}
      />
    </div>
  )
}
/** 折叠一个分支只隐藏它的后代，保留父区间的完整耗时。 */
function Calls({ run, choose, focus, unit }: TraceProps) {
  const [hidden, setHidden] = useState<string[]>([])
  const calls = callTree(run.calls)
  const top = Math.max(...calls.map((x) => x.duration), 1e-9)
  const shown = calls.filter((x) => !x.branch.slice(0, -1).some((p) => hidden.includes(p.id)))
  return (
    <div className="calls">
      {shown.map((x) => {
        const folded = hidden.includes(x.id)
        return (
          <div
            key={x.id}
            className={cx('call-row', x.id === focus.id && 'selected')}
            style={{ paddingLeft: Math.min(x.depth, 8) * 24 + 12 }}
          >
            {x.children.length ? (
              <button
                title={folded ? '展开' : '折叠'}
                aria-expanded={!folded}
                aria-label={(folded ? '展开 ' : '折叠 ') + x.label}
                onClick={() => setHidden(folded ? hidden.filter((k) => k !== x.id) : [...hidden, x.id])}
              >
                {folded ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
              </button>
            ) : (
              <span className="call-leaf" />
            )}
            <button onClick={() => choose(x.id)}>
              <span>{x.label}</span>
              <span className="call-bar">
                <i
                  style={{ width: (x.duration * 100) / top + '%', background: palette[x.depth % palette.length] }}
                />
              </span>
              <code>
                {fmt(x.duration)} {unit}
              </code>
            </button>
          </div>
        )
      })}
    </div>
  )
}
/** 一次执行按相对时间对齐。不同轨道仍使用同一组零点和刻度。 */
function Spans({ run, unit, focus, choose, lanes }: { lanes: boolean } & TraceProps) {
  const tree = callTree(run.calls)
  const rows = lanes
    ? packTracks(run.calls)
    : tree.map((c) => ({ name: ' '.repeat(c.depth * 2) + c.label, calls: [c] }))
  const start = Math.min(...run.calls.map((c) => c.start)),
    end = Math.max(...run.calls.map((c) => c.end))
  const span = Math.max(1e-8, end - start)
  /** 根据采样的真实时间跨度定位事件，统一时间轴的起点。 */
  const x = (v: number) => 166 + ((v - start) / span) * 689
  const stride = lanes ? 72 : 30
  const h = rows.length * stride + 66
  /** 按行号和行距确定该事件的纵向位置。 */
  const y = (n: number) => 52 + n * stride
  return (
    <Plot
      label={lanes ? '按轨道划分的执行区间' : '按起止时间排列的调用瀑布图'}
      height={h}
      min={730}
      after={'横轴为相对采样起点的读数，单位 ' + unit + '。小于一个像素的区间用细线标出。'}
    >
      {Array.from({ length: 7 }, (_, i) => {
        const tick = start + (span * i) / 6
        return (
          <g key={i}>
            <line x1={x(tick)} x2={x(tick)} y1={35} y2={h - 17} stroke="var(--border)" />
            <text x={x(tick)} y={24} className="svg-muted" textAnchor="middle">
              {fmt(tick)}
            </text>
          </g>
        )
      })}
      {rows.map((row, i) => (
        <g key={i}>
          <text x={15} y={y(i) + 5} className="mono-svg" xmlSpace="preserve">
            {shorten(row.name.trim(), 10)}
          </text>
          <line x1={8} x2={884} y1={y(i) + stride * 0.5} y2={y(i) + stride * 0.5} stroke="var(--line)" />
          {row.calls.map((t) => {
            const pos = x(t.start),
              w = Math.max(0.8, x(t.end) - pos),
              active = t.id === focus.id
            const tone = palette[(lanes ? i : tree.find((m) => m.id === t.id)?.depth || 0) % palette.length]
            return (
              <Hit
                key={t.id}
                title={t.label + ' · ' + fmt(t.start) + '–' + fmt(t.end) + ' ' + unit}
                onPick={() => choose(t.id)}
              >
                <rect
                  x={pos}
                  y={y(i) - (lanes ? 14 : 8)}
                  height={lanes ? 28 : 16}
                  width={w}
                  rx={Math.min(4, w / 2)}
                  fill={tone}
                  stroke={active ? 'var(--strong)' : 'none'}
                  strokeWidth={1.7}
                />
                {!lanes && (
                  <text
                    x={pos + w > 776 ? pos - 7 : pos + w + 6}
                    y={y(i) + 4}
                    className="svg-muted"
                    textAnchor={pos + w > 776 ? 'end' : 'start'}
                  >
                    {fmt(t.end - t.start)}
                  </text>
                )}
                {lanes && w > 44 && (
                  <text className="plot-on-fill" x={pos + w / 2} y={y(i) + 4} textAnchor="middle">
                    {shorten(t.label, (w - 19) / 12)}
                  </text>
                )}
                {lanes && active && (
                  <text
                    x={Math.max(202, Math.min(807, pos + w / 2))}
                    y={y(i) + 29}
                    textAnchor="middle"
                    className="svg-muted"
                  >
                    {t.label} · {fmt(t.end - t.start)}
                  </text>
                )}
              </Hit>
            )
          })}
        </g>
      ))}
    </Plot>
  )
}
/** 火焰图以真实嵌套区间的包含时间聚合相同路径，保留选中项的次数和分母。 */
function Flame({ runs, unit }: { runs: TraceRun[]; unit: string }) {
  const [path, setPath] = useState('')
  const data = useMemo(() => aggregateStacks(runs), [runs])
  const top = data.flat.find((x) => x.id === path) ?? data.flat[0]!
  const h = 63 * (data.depth + 1) + 60
  if (data.total <= 0 || data.overlap) return <Empty label="区间没有正时长或子区间相互重叠，无法累加栈宽度" />
  return (
    <>
      <Plot
        label="按同名父路径聚合包含时间"
        height={h}
        min={610}
        after={
          '合并 ' +
          runs.length +
          ' 次追踪。宽度为同一路径所有区间的耗时之和，横向位置不代表时间先后。空白包含未细分的采集开销。'
        }
      >
        {data.flat.map((x) => {
          const width = (x.duration / data.total) * 866,
            pos = 17 + (x.offset / data.total) * 866,
            y = h - 77 - x.depth * 63
          const text = fmt(x.duration) + ' ' + unit
          return (
            <Hit
              key={x.id}
              title={x.path.join(' → ') + ' · ' + text + ' / ' + x.count + ' 次'}
              onPick={() => setPath(x.id)}
            >
              <rect
                x={pos}
                y={y}
                width={Math.max(0.5, width - 1)}
                height={60}
                rx={4}
                fill={['#e49850', '#e1af63', '#edcd85', '#e48460'][x.depth % 4]}
                stroke={x === top ? 'var(--strong)' : 'var(--surface)'}
                strokeWidth={x === top ? 2 : 1}
              />
              {width > 34 && (
                <text x={pos + width / 2} y={y + 26} className="plot-on-fill" textAnchor="middle">
                  {shorten(x.name, (width - 14) / 14)}
                </text>
              )}
              {width > 70 && (
                <text x={pos + width / 2} y={y + 45} className="plot-on-fill" textAnchor="middle">
                  {text}
                </text>
              )}
            </Hit>
          )
        })}
        <text x={18} y={21} className="svg-muted">
          子调用 ↑
        </text>
      </Plot>
      <div className="point-info">
        <div className="row wrap spread">
          <strong>{top.path.join(' → ')}</strong>
          <span>
            {fmt(top.duration)} / {fmt(data.total)} {unit} · {((top.duration / data.total) * 100).toFixed(1)}% ·{' '}
            {top.count} 次
          </span>
        </div>
        <Select
          label="选择栈路径"
          value={top.id}
          onChange={setPath}
          options={data.flat.map((x) => [x.id, x.path.join(' → ')])}
        />
      </div>
    </>
  )
}
/** 将每次实际运算的输入、参数和输出依次展开，支持任意方向逐步定位。 */
function Steps({ run, unit }: TraceProps) {
  const tree = callTree(run.calls)
  const operations = tree.filter((t) => t.input !== undefined && t.output !== undefined && !t.children.length)
  const available = operations.length ? operations : tree.filter((t) => !t.children.length)
  const [index, setIndex] = useState(0)
  const active = available[Math.min(index, available.length - 1)]
  if (!active) return <Empty label="没有可供逐步查看的叶子调用" />
  return (
    <div className="step-trace">
      <div className="row wrap spread">
        <div className="row wrap chips">
          {available.map((x, i) => (
            <button key={x.id} className={cx(active === x && 'active')} onClick={() => setIndex(i)}>
              {i + 1} · {x.label}
            </button>
          ))}
        </div>
      </div>
      <div className="step-compare">
        <div>
          <small>输入</small>
          <strong>{plain(active.input)}</strong>
        </div>
        <div>
          <small>
            {active.label} · {plain(active.argument)}
          </small>
          <svg width="82" height="22" viewBox="0 0 82 22">
            <Arrow d="M0 11H80" color="var(--accent)" />
          </svg>
          <code>
            {fmt(active.duration)} {unit}
          </code>
        </div>
        <div>
          <small>输出</small>
          <strong>{plain(active.output)}</strong>
        </div>
      </div>
      <div className="row spread">
        <Button kind="border" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <ArrowLeft size={14} />
          上一步
        </Button>
        <span>
          {index + 1} / {available.length}
        </span>
        <Button kind="solid" disabled={index >= available.length - 1} onClick={() => setIndex(index + 1)}>
          下一步 <ArrowRight size={14} />
        </Button>
      </div>
      <div className="table-shell">
        <table className="table">
          <thead>
            <tr>
              <th>操作</th>
              <th>实参</th>
              <th>输入</th>
              <th>输出</th>
            </tr>
          </thead>
          <tbody>
            {available.map((x, i) => (
              <tr key={x.id} className={cx(active === x && 'selected')}>
                <th>
                  <button className="text-button" onClick={() => setIndex(i)}>
                    {x.label}
                  </button>
                </th>
                <td>{plain(x.argument)}</td>
                <td>
                  <code>{plain(x.input)}</code>
                </td>
                <td>
                  <code>{plain(x.output)}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
/** 业务采样与插桩数据通过显式的场景和步骤关联。未关联数据单独标明。 */
export function TraceView() {
  const { review: r, cursor: c, select } = useReport()
  const t = r.trace!
  const runs = useMemo(() => [t, ...(t.runs || [])], [t])
  const [fallback, setFallback] = useState(0)
  const [key, choose] = useState('')
  const [scope, setScope] = useState<'all' | 'single'>('all')
  const selected = runs.find((o) => o.scene === c.scene && (o.step || 1) === c.step + 1)
  const run = selected ?? runs[fallback]!
  const focus = run.calls.find((x) => x.id === key) ?? run.calls[0]!
  const params = { run, unit: t.unit, focus, choose }
  const aggregate = c.view === 'A08'
  const version = r.versions.find((v) => v.id === run.version)
  /** 切换样本时同步关联行为位置，不改变已选图表。 */
  function pick(index: string) {
    const x = runs[Number(index)]!
    setFallback(Number(index))
    choose('')
    if (x.scene && r.scenes.some((s) => s.id === x.scene))
      select({ scene: x.scene, step: (x.step || 1) - 1 }, true)
  }
  return (
    <>
      <div className="control-row row wrap spread">
        <div className="row wrap">
          {aggregate && (
            <Segmented
              label="栈聚合范围"
              current={scope}
              select={setScope}
              options={[
                ['all', '全部 ' + runs.length + ' 次'],
                ['single', '一次执行'],
              ]}
            />
          )}
          {(!aggregate || scope === 'single') && (
            <Select
              label="调用记录"
              value={String(runs.indexOf(run))}
              options={runs.map((x, i) => [String(i), x.label])}
              onChange={pick}
            />
          )}
          <span className="subtle">
            {version?.label} {version?.sha?.slice(0, 8)}
          </span>
        </div>
        {run.scene && (!aggregate || scope === 'single') && (
          <Button
            compact
            kind="border"
            onClick={() =>
              select({
                scene: run.scene,
                step: (run.step || 1) - 1,
                view: 'compare',
                mode: 'versions',
                right: run.version,
              })
            }
          >
            关联结果 <ArrowUpRight size={13} />
          </Button>
        )}
      </div>
      {aggregate ? (
        <Flame runs={scope === 'all' ? runs : [run]} unit={t.unit} />
      ) : c.view === 'E03' ? (
        <Steps key={runs.indexOf(run)} {...params} />
      ) : (
        <>
          {c.view === 'A03' ? (
            <Calls key={runs.indexOf(run)} {...params} />
          ) : (
            <Spans lanes={c.view === 'E08'} {...params} />
          )}
          <Readout {...params} />
        </>
      )}
      {t.note && <p className="footnote">{t.note}</p>}
    </>
  )
}
