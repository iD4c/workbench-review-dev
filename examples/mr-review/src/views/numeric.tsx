import { useMemo, useState } from 'react'
import { ArrowUpRight, Minus, Plus } from 'lucide-react'
import { directional, points } from '../core/engine'
import { describe, extent, finite, histogram, metricsOf, readMeasure } from '../core/statistics'
import type { NumericReading } from '../core/statistics'
import { Badge, Button, cx, Empty, IconButton, Segmented, Select } from '../ui/atoms'
import { useSelection } from '../ui/host'
import { SceneSwitch, VersionSwitch } from './compare'
import { fmt, Hit, Plot, PointInfo, shorten } from './plot'

type Column = 'a' | 'b'
type Names = Record<Column, string>
type Scope = {
  rows: NumericReading[]
  names: Names
  unit: string
  choose: (rows: NumericReading[], label: string) => void
}
const columns: Column[] = ['a', 'b']
const series = { a: 'var(--blue)', b: 'var(--teal)', target: 'var(--orange)' }
/** 以原采样顺序绘制。没有时间戳的记录只按步骤间隔，无值就断线。 */
function Trend({ rows, names, unit }: { rows: NumericReading[]; names: Names; unit: string }) {
  const { cursor: c, select } = useSelection()
  const [hidden, hide] = useState<string[]>([])
  const reference = rows.some((r) => r.target !== undefined)
  const keys: (Column | 'target')[] = reference ? ['target', 'a', 'b'] : ['a', 'b']
  const { low, high, ticks } = extent(rows.flatMap((row) => keys.map((k) => row[k]).filter(finite)))
  /** 按采样顺序排列趋势点，单个样本放在横轴中央。 */
  const x = (i: number) => (rows.length === 1 ? 456 : 93 + (i * 750) / (rows.length - 1))
  /** 将指标值投影到由下往上递增的纵轴。 */
  const y = (v: number) => 282 - (233 * (v - low)) / (high - low)
  const width = Math.min(129, 710 / rows.length)
  const value = rows.find((r) => r.frame.index === c.step)
  const labels = { ...names, target: '预期' }
  return (
    <>
      <div className="series-tools row wrap">
        {[...keys].reverse().map((k) => (
          <button
            key={k}
            className={cx(hidden.includes(k) && 'off')}
            onClick={() => hide(hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k])}
            aria-pressed={!hidden.includes(k)}
          >
            <span className={k === 'target' ? 'dashed' : ''} style={{ color: series[k] }} />
            {labels[k]}
            <b>{finite(value?.[k]) ? fmt(value![k]!) : '—'}</b>
          </button>
        ))}
        <small className="end">{unit}</small>
      </div>
      <Plot
        height={360}
        min={Math.max(605, Math.min(1830, rows.length * 69))}
        label="按步骤比较读数"
        after="横轴依次排列事件，间距不代表持续时间。重合的线表示实测值相同，横杠或断线表示未取得数值。"
      >
        {ticks.map((v, i) => (
          <g key={i}>
            <line
              x1={75}
              x2={864}
              y1={y(v)}
              y2={y(v)}
              stroke={v ? 'var(--border)' : 'var(--muted-mark)'}
              strokeDasharray={v ? '4 4' : undefined}
            />
            <text x={65} y={y(v) + 4} textAnchor="end" className="svg-muted">
              {fmt(v)}
            </text>
          </g>
        ))}
        <text x={57} y={21} className="svg-muted">
          {shorten(unit, 14)}
        </text>
        {value && (
          <line x1={x(c.step)} y1={34} x2={x(c.step)} y2={290} stroke="var(--muted-mark)" strokeDasharray="4 4" />
        )}
        {keys
          .filter((k) => !hidden.includes(k))
          .map((k) => {
            let path = '',
              prior = false
            for (const [i, row] of rows.entries()) {
              const v = row[k]
              if (finite(v)) path += (prior ? ' L' : ' M') + x(i) + ' ' + y(v)
              prior = finite(v)
            }
            return (
              <g key={k}>
                <path
                  d={path}
                  stroke={series[k]}
                  strokeWidth={k === 'target' ? 2.2 : 2.6}
                  fill="none"
                  strokeDasharray={k === 'target' ? '6 6' : undefined}
                  strokeLinejoin="round"
                />
                {rows.map((row, i) => {
                  const v = row[k]
                  if (!finite(v)) return null
                  return k === 'target' ? (
                    <rect
                      key={i}
                      x={x(i) - 7}
                      y={y(v) - 7}
                      width={14}
                      height={14}
                      rx={3}
                      stroke={series[k]}
                      strokeWidth={1.6}
                      fill="var(--surface)"
                    />
                  ) : (
                    <circle
                      key={i}
                      cx={x(i)}
                      cy={y(v)}
                      r={k === 'a' ? 5 : 3.4}
                      fill={k === 'a' ? 'var(--surface)' : series[k]}
                      stroke={series[k]}
                      strokeWidth={k === 'a' ? 2 : 1}
                    />
                  )
                })}
              </g>
            )
          })}
        {rows.map((row, i) => {
          const active = i === c.step
          const tooltip = keys
            .map((k) => labels[k] + ' ' + (finite(row[k]) ? fmt(row[k]!) + unit : '—'))
            .join('　')
          return (
            <Hit
              key={i}
              onPick={() => select({ step: row.frame.index }, true)}
              title={row.frame.label + ' · ' + tooltip}
            >
              <rect
                x={Math.max(71, x(i) - width / 2)}
                y={32}
                width={i === 0 || i === rows.length - 1 ? width * 0.69 : width}
                height={304}
                rx={7}
                fill={active ? 'var(--teal-mark)' : 'transparent'}
                fillOpacity={0.055}
              />
              <text x={x(i)} y={307} className="svg-muted" textAnchor="middle">
                {i + 1}
              </text>
              <text
                x={Math.min(x(i), 824)}
                y={328}
                textAnchor="middle"
                style={{
                  fill: active ? 'var(--accent)' : 'var(--muted)',
                  fontSize: 12,
                  fontWeight: active ? 650 : 400,
                }}
              >
                {shorten(row.frame.label, Math.min(8, width / 13))}
              </text>
            </Hit>
          )
        })}
        {value && (
          <text
            x={Math.max(158, Math.min(x(c.step), 753))}
            y={22}
            textAnchor="middle"
            style={{ fill: 'var(--accent)', fontWeight: 600 }}
          >
            {finite(value.b) ? fmt(value.b) + ' ' + shorten(unit, 12) : '未记录'}
          </text>
        )}
      </Plot>
      <PointInfo />
    </>
  )
}
/** 横坐标与纵坐标共用相同数值范围。完全重合的点使用同一个圆，点击展开全部对应记录。 */
function Scatter({ rows, choose, names, unit }: Scope) {
  const ok = rows.filter((r) => finite(r.a) && finite(r.b))
  if (!ok.length) return <Empty label="没有同时测到两版数值的时刻" />
  const { low, high, ticks } = extent(ok.flatMap((row) => [row.a!, row.b!]))
  /** 将基线读数映射到散点图横轴。 */
  const x = (v: number) => 90 + (464 * (v - low)) / (high - low)
  /** 将另一版读数映射到同一量程的纵轴。 */
  const y = (v: number) => 514 - (464 * (v - low)) / (high - low)
  const groups = new Map<string, NumericReading[]>()
  for (const row of ok) {
    const key = JSON.stringify([row.a, row.b])
    groups.set(key, [...(groups.get(key) || []), row])
  }
  return (
    <Plot
      label="两个版本同一时刻的读数"
      width={660}
      height={582}
      min={416}
      after={
        '斜线表示两版数值相同。圆越大，重合时刻越多。有效配对 ' +
        ok.length +
        ' 组，另有 ' +
        (rows.length - ok.length) +
        ' 组没有两侧读数。'
      }
    >
      {ticks.map((v, i) => (
        <g key={i}>
          <line x1={x(v)} y1={50} x2={x(v)} y2={514} stroke="var(--border)" />
          <line x1={90} y1={y(v)} x2={554} y2={y(v)} stroke="var(--border)" />
          <text x={x(v)} y={541} textAnchor="middle" className="svg-muted">
            {fmt(v)}
          </text>
          <text x={68} y={y(v) + 5} textAnchor="end" className="svg-muted">
            {fmt(v)}
          </text>
        </g>
      ))}
      <line x1={90} y1={514} x2={554} y2={50} stroke="var(--muted-mark)" strokeWidth={1.7} strokeDasharray="5 5" />
      <text x={90} y={25}>
        {names.b} · {shorten(unit, 14)}
      </text>
      <text x={554} y={571} textAnchor="end">
        {names.a} · {shorten(unit, 14)}
      </text>
      {[...groups]
        .sort((a, b) => b[1].length - a[1].length)
        .map(([key, items]) => {
          const a = items[0]!.a!,
            b = items[0]!.b!,
            n = items.length
          const label = fmt(a) + ' → ' + fmt(b) + ' ' + unit
          const color = b === a ? 'var(--blue)' : b > a ? 'var(--orange)' : 'var(--teal)'
          return (
            <Hit key={key} title={label + ' · ' + n + ' 个时刻'} onPick={() => choose(items, label)}>
              <circle
                cx={x(a)}
                cy={y(b)}
                r={4 + Math.sqrt(n) * 3.5}
                fill={color}
                fillOpacity={0.62}
                stroke={color}
                strokeWidth={1.4}
              />
              {n >= 3 && (
                <text x={x(a)} y={y(b) + 4} textAnchor="middle" style={{ fontSize: 11, fontWeight: 600 }}>
                  {n}
                </text>
              )}
            </Hit>
          )
        })}
    </Plot>
  )
}
/** 两组数据共用等宽数值区间。选中任一柱形，可回查其中的原始数据。 */
function Histogram({ rows, unit, choose, names }: Scope) {
  const [n, setN] = useState(7)
  const bars = histogram(rows, n)
  const max = Math.max(1, ...bars.flatMap((b) => [b.a.length, b.b.length]))
  const stride = 804 / Math.max(1, bars.length)
  const width = Math.min(64, stride * 0.4)
  /** 取每个区间在直方图中的水平中心。 */
  const x = (i: number) => 63 + i * stride + stride * 0.5
  /** 按最高频次数缩放各柱的顶部位置。 */
  const y = (v: number) => 272 - (v / max) * 220
  const ticks = Array.from(new Set(Array.from({ length: 5 }, (_, i) => Math.round((max * i) / 4))))
  return (
    <>
      <div className="row wrap histogram-tools">
        <small>区间数</small>
        <IconButton
          icon={Minus}
          label="减少区间"
          disabled={n <= 2 || bars.length <= 1}
          onClick={() => setN(n - 1)}
        />
        <b>{bars.length}</b>
        <IconButton
          icon={Plus}
          label="增加区间"
          disabled={n >= 14 || bars.length <= 1}
          onClick={() => setN(n + 1)}
        />
      </div>
      <Plot
        label="两版等宽直方图"
        height={334}
        min={Math.max(520, 85 * bars.length)}
        after={'横轴为读数范围（' + unit + '），纵轴为采样次数。每个区间含左端点，最后一个也含最大值。'}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={60} x2={872} y1={y(t)} y2={y(t)} stroke="var(--border)" />
            <text className="svg-muted" x={44} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const label = b.lo === b.hi ? fmt(b.lo) : fmt(b.lo) + ' ~ ' + fmt(b.hi)
          return (
            <g key={i}>
              {columns.map((k, j) => {
                const len = b[k].length,
                  lx = x(i) + (j ? 2 : -width - 2)
                return (
                  <Hit
                    key={k}
                    title={names[k] + ' · ' + label + ' · ' + len + ' 个时刻'}
                    onPick={() => choose(b[k], names[k] + ' · ' + label + ' ' + unit)}
                  >
                    <rect
                      x={lx}
                      y={y(len)}
                      width={width}
                      height={Math.max(0.75, 272 - y(len))}
                      rx={3}
                      fill={series[k]}
                      opacity={0.83}
                    />
                    <text
                      x={lx + width * 0.5}
                      y={y(len) - 7}
                      textAnchor="middle"
                      style={{ fill: series[k], fontWeight: 600 }}
                    >
                      {len}
                    </text>
                  </Hit>
                )
              })}
              <text className="svg-muted" x={x(i) - stride / 2} y={299} textAnchor="middle">
                {fmt(b.lo)}
              </text>
              {i === bars.length - 1 && b.hi !== b.lo && (
                <text x={x(i) + stride / 2} y={299} className="svg-muted" textAnchor="middle">
                  {fmt(b.hi)}
                </text>
              )}
            </g>
          )
        })}
      </Plot>
    </>
  )
}
/** 采用同一分位数算法计算两列，显式标出须外样本。 */
function Boxes({ rows, unit, names, choose }: Scope) {
  const numbers = rows.flatMap((r) => [r.a, r.b].filter(finite))
  const { low, high, ticks } = extent(numbers)
  /** 让各组分位数使用同一横轴，便于比较分布。 */
  const x = (v: number) => 148 + (706 * (v - low)) / (high - low)
  const summaries = columns.map((k) => ({ key: k, d: describe(rows.map((row) => row[k]).filter(finite)) }))
  return (
    <>
      <Plot
        label="数值分布箱线图"
        height={288}
        min={602}
        after="中线是中位数，箱体覆盖中间一半读数。须止于 1.5 倍四分位距以内的最远读数，圆点只表示统计离群。"
      >
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1={x(v)} x2={x(v)} y1={25} y2={241} stroke="var(--border)" />
            <text x={x(v)} y={266} textAnchor="middle" className="svg-muted">
              {fmt(v)}
            </text>
          </g>
        ))}
        {summaries.map(({ key: k, d }, i) => {
          const y = 76 + 112 * i
          if (!d)
            return (
              <text x={20} y={y} key={k}>
                {names[k]} · 缺少数值
              </text>
            )
          return (
            <g key={k}>
              <text x={20} y={y + 4}>
                {names[k]}
              </text>
              <Hit
                title={names[k] + ' · 中位数 ' + fmt(d.median) + ' ' + unit}
                onPick={() =>
                  choose(
                    rows.filter((r) => finite(r[k]) && r[k]! >= d.q1 && r[k]! <= d.q3),
                    names[k] + ' · 箱体内',
                  )
                }
              >
                <line x1={x(d.lo)} x2={x(d.hi)} y1={y} y2={y} stroke={series[k]} strokeWidth={2} />
                {[d.lo, d.hi].map((n, j) => (
                  <line key={j} x1={x(n)} x2={x(n)} y1={y - 12} y2={y + 12} stroke={series[k]} strokeWidth={2} />
                ))}
                <rect
                  x={x(d.q1)}
                  y={y - 23}
                  width={Math.max(1, x(d.q3) - x(d.q1))}
                  height={46}
                  stroke={series[k]}
                  strokeWidth={1.8}
                  fill={k === 'a' ? 'var(--blue-soft)' : 'var(--teal-soft)'}
                  rx={3}
                />
                <line
                  x1={x(d.median)}
                  x2={x(d.median)}
                  y1={y - 23}
                  y2={y + 23}
                  stroke={series[k]}
                  strokeWidth={3}
                />
                <text x={x(d.median)} y={y - 33} textAnchor="middle" style={{ fill: series[k] }}>
                  {fmt(d.median)}
                </text>
              </Hit>
              {[...new Set(d.outliers)].map((value) => (
                <Hit
                  title={names[k] + ' · ' + fmt(value)}
                  key={value}
                  onPick={() =>
                    choose(
                      rows.filter((r) => r[k] === value),
                      names[k] + ' · 箱须外 ' + fmt(value),
                    )
                  }
                >
                  <circle cx={x(value)} cy={y} r={5} fill="var(--surface)" stroke={series[k]} strokeWidth={2} />
                </Hit>
              ))}
            </g>
          )
        })}
      </Plot>
      <div className="table-shell measurements">
        <table className="table">
          <thead>
            <tr>
              <th>{unit}</th>
              <th>数量</th>
              <th>下须</th>
              <th>Q1</th>
              <th>中位数</th>
              <th>Q3</th>
              <th>上须</th>
              <th>须外</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map(({ key: k, d }) =>
              d ? (
                <tr key={k}>
                  <th>{names[k]}</th>
                  {[d.count, d.lo, d.q1, d.median, d.q3, d.hi, d.outliers.length].map((v, i) => (
                    <td key={i}>{fmt(v)}</td>
                  ))}
                </tr>
              ) : null,
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
/** 对图中的点、柱和箱体反查参与计算的时刻。 */
function Subset({
  rows,
  label,
  clear,
  unit,
}: {
  rows: NumericReading[]
  label: string
  clear: () => void
  unit: string
}) {
  const { select, cursor: c, review: r } = useSelection()
  return (
    <>
      <div className="row spread block-title">
        <h3>
          {label} <span className="count">{rows.length}</span>
        </h3>
        <Button compact onClick={clear}>
          清除选择
        </Button>
      </div>
      <div className="table-shell">
        <table className="table">
          <thead>
            <tr>
              <th>场景与步骤</th>
              <th>{r.versions.find((x) => x.id === c.left)?.label}</th>
              <th>{r.versions.find((x) => x.id === c.right)?.label}</th>
              <th>结果判定</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.scene.id + ':' + x.frame.index}>
                <th>
                  <button
                    className="text-button"
                    onClick={() =>
                      select({ scene: x.scene.id, step: x.frame.index, view: 'compare', mode: 'versions' })
                    }
                  >
                    {x.scene.label} · {x.frame.label} <ArrowUpRight size={12} />
                  </button>
                </th>
                <td>{finite(x.a) ? fmt(x.a) + ' ' + unit : '—'}</td>
                <td>{finite(x.b) ? fmt(x.b) + ' ' + unit : '—'}</td>
                <td>
                  <Badge state={x.verdict} label={directional(r, c, x.verdict)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
/** 所有数值图复用同一批读数与过滤规则。切换指标后，之前的图形选择自动失效。 */
export function Numeric() {
  const { review: r, cursor: c, scene: s, frame: f, select } = useSelection()
  const trend = c.view === 'D01'
  const scope = c.single ? 'scene' : 'all'
  const metric = c.metric || ''
  const residual = !!c.residual
  /** 分享链接保留读数、差值开关和统计范围。 */
  function setScope(name: 'scene' | 'all') {
    select({ single: name === 'scene' || undefined }, true)
  }
  /** 改变指标后重新选图，保留同一个采样点。 */
  function setMetric(id: string) {
    select({ metric: id }, true)
  }
  /** 展示差值只影响画图，不会修改原始记录。 */
  function setResidual(enabled: boolean) {
    select({ residual: enabled || undefined }, true)
  }
  const [picked, setPicked] = useState<{ key: string; data: NumericReading[]; label: string }>()
  const all = useMemo(() => points(r, c.left, c.right), [r, c.left, c.right])
  const options = useMemo(() => metricsOf(r), [r])
  const current = all.find((x) => x.frame === f)!
  const uses = trend || scope === 'scene'
  const data = uses ? all.filter((p) => p.scene === s) : all
  /** 指标只要任意一列有采样，就能用于趋势或分布。 */
  function has(p: typeof current, m: (typeof options)[number]) {
    const x = readMeasure(p, m, c.left, c.right)
    return finite(x.a) || finite(x.b)
  }
  const ready = options
    .map((m) => ({ m, count: data.filter((p) => has(p, m)).length }))
    .filter((x) => x.count >= (trend ? 2 : 1))
    .sort((a, b) => b.count - a.count)
  const enabled = ready.map((x) => x.m)
  const preferred = Object.values(f.regions || {})
    .flat()
    .map((x) => x.label)
  const m =
    enabled.find((x) => x.id === metric || x.name === metric) ??
    enabled.find((x) => preferred.some((label) => x.name.startsWith(label + ' · '))) ??
    ready.find((x) => x.count > 1 && has(current, x.m))?.m ??
    enabled[0]
  if (!m)
    return (
      <>
        <ChartToolsFallback />
        <Empty label="这组样本没有可比较的数值">
          <Button
            kind="border"
            onClick={() => {
              const p = all.find((p) => options.some((m) => has(p, m)))
              if (p) select({ scene: p.scene.id, step: p.frame.index })
            }}
          >
            跳到有读数的时刻
          </Button>
        </Empty>
      </>
    )
  const canDelta = m.direct && data.some((p) => readMeasure(p, m, c.left, c.right).target !== undefined)
  const diff = canDelta && residual
  const rows = data.map((p) => readMeasure(p, m, c.left, c.right, diff))
  const valid = rows.filter((p) => finite(p.a) || finite(p.b))
  const names = {
    a: r.versions.find((v) => v.id === c.left)!.label,
    b: r.versions.find((v) => v.id === c.right)!.label,
  }
  const unit = m.unit || m.name
  const key = [c.left, c.right, m.id, uses ? s.id : 'all', diff].join(':')
  const args: Scope = { unit, rows, names, choose: (data, label) => setPicked({ key, data, label }) }
  return (
    <>
      <div className="control-row row wrap spread">
        {trend ? (
          <SceneSwitch />
        ) : (
          <div className="row wrap">
            <Segmented
              label="采样范围"
              current={scope}
              select={setScope}
              options={[
                ['all', '全部场景'],
                ['scene', '单一场景'],
              ]}
            />
            {uses && <SceneSwitch />}
          </div>
        )}
        <VersionSwitch />
      </div>
      <div className="row wrap spread metric-bar">
        <div className="row wrap">
          {enabled.length > 1 ? (
            <Select
              label="数值指标"
              value={m.id}
              onChange={setMetric}
              options={enabled.map((x) => [x.id, x.name + (x.unit ? ' · ' + x.unit : '')])}
            />
          ) : (
            <strong>
              {m.name} {m.unit}
            </strong>
          )}
          {canDelta && (
            <label className="row">
              <input type="checkbox" checked={residual} onChange={(e) => setResidual(e.target.checked)} />
              减去预期
            </label>
          )}
        </div>
        <small>
          {valid.length} 个时刻有数值{diff ? ' · 显示与预期的差值' : ''}
        </small>
      </div>
      {!trend && (
        <div className="legend numeric-legend">
          {columns.map((k) => (
            <span key={k}>
              <i className="dot" style={{ background: series[k] }} />
              {names[k]} · {valid.filter((p) => finite(p[k])).length} 次
            </span>
          ))}
          <span>{unit}</span>
        </div>
      )}
      {!valid.length ? (
        <Empty label="这组样本没有可绘制的数值" />
      ) : trend ? (
        <Trend rows={rows} names={names} unit={unit} />
      ) : c.view === 'D02' ? (
        <Histogram {...args} />
      ) : c.view === 'D03' ? (
        <div className="scatter">
          <Scatter {...args} />
        </div>
      ) : (
        <Boxes {...args} />
      )}
      {!trend && picked?.key === key && (
        <Subset rows={picked.data} label={picked.label} unit={unit} clear={() => setPicked(undefined)} />
      )}
    </>
  )
}
/** 切换到没有指标的场景后，仍保留返回有读数场景的选择器。 */
function ChartToolsFallback() {
  return (
    <div className="row wrap spread control-row">
      <SceneSwitch />
      <VersionSwitch />
    </div>
  )
}
