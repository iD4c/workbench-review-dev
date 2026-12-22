import { useId } from 'react'
import type { ReactNode, CSSProperties } from 'react'
import { ArrowUpRight, ChevronRight } from 'lucide-react'
import { check, directional, display, verdict, verdicts } from '../core/engine'
import { Badge, Button, CheckBadge, cx } from '../ui/atoms'
import { useSelection } from '../ui/host'
import { Expected, SceneSwitch, VersionSwitch } from './compare'
import type { Verdict } from '../core/types'

export const tint = ['var(--blue)', 'var(--teal)', 'var(--violet)', 'var(--orange)', 'var(--red)', 'var(--green)']
export const palette = [
  'var(--blue-mark)',
  'var(--teal-mark)',
  'var(--violet-mark)',
  'var(--orange-mark)',
  'var(--red-mark)',
  'var(--green-mark)',
]
/** 优先保留最有区分度的前几个字，完整值通过 title 或选中信息查看。 */
export function shorten(s: string, limit = 18) {
  const text = String(s).replace(/\s+/g, ' ')
  let width = 0,
    output = ''
  for (const ch of text) {
    width += /[^\x00-\xff]/.test(ch) ? 1 : 0.57
    if (width > limit) return output + '…'
    output += ch
  }
  return output
}
/** 数值仅在绘图标签上压缩，详情区域保留原始读数。 */
export function fmt(x: number) {
  return Number(x.toFixed(3)).toLocaleString('zh-CN', { maximumFractionDigits: 3 })
}
/** 横向空间不足时只让图本身滚动。 */
export function Plot({
  width = 900,
  height,
  min = 590,
  label,
  children,
  after,
}: {
  width?: number
  height: number
  min?: number
  label: string
  children: ReactNode
  after?: ReactNode
}) {
  return (
    <figure className="chart">
      <div className="plot-scroll">
        <svg
          className="plot"
          role="group"
          aria-label={label}
          viewBox={`0 0 ${width} ${height}`}
          style={{ minWidth: min, maxWidth: Math.max(width, 1060) }}
        >
          <title>{label}</title>
          {children}
        </svg>
      </div>
      {after && <figcaption>{after}</figcaption>}
    </figure>
  )
}
/** 可用键盘选择的图形。 */
export function Hit({
  title,
  onPick,
  children,
  className,
  style,
}: {
  title: string
  onPick?: () => void
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  return (
    <g
      className={cx(className, !!onPick && 'hit')}
      style={style}
      aria-label={title}
      role={onPick ? 'button' : undefined}
      tabIndex={onPick ? 0 : undefined}
      onClick={onPick}
      onKeyDown={(e) => {
        if (onPick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onPick()
        }
      }}
    >
      <title>{title}</title>
      {children}
    </g>
  )
}
/** 折线与曲线可复用方向标识。箭头只表示数据给出的方向。 */
export function Arrow({
  d,
  color = 'var(--muted-mark)',
  dashed = false,
  width = 1.6,
  head = true,
}: {
  d: string
  color?: string
  dashed?: boolean
  width?: number
  head?: boolean
}) {
  const id = 'arrow-' + useId().replaceAll(':', '')
  return (
    <g aria-hidden="true">
      {head && (
        <defs>
          <marker
            id={id}
            markerUnits="userSpaceOnUse"
            markerWidth="10"
            markerHeight="10"
            refX="8"
            refY="4"
            orient="auto"
          >
            <path d="M0 0 L8 4 L0 8 Z" fill={color} />
          </marker>
        </defs>
      )}
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dashed ? '5 5' : undefined}
        markerEnd={head ? 'url(#' + id + ')' : undefined}
      />
    </g>
  )
}
/** 两节点的端点之间平滑连接。 */
export function curve(x: number, y: number, w: number, z: number) {
  const mid = (x + w) / 2
  return `M${x} ${y} C${mid} ${y} ${mid} ${z} ${w} ${z}`
}
/** 图节点使用与表格完全相同的结果颜色。 */
export function Node({
  x,
  y,
  w = 175,
  h = 58,
  title,
  subtitle,
  state,
  active = false,
  onPick,
  caption,
}: {
  x: number
  y: number
  w?: number
  h?: number
  title: string
  subtitle?: string
  state?: Verdict
  active?: boolean
  onPick?: () => void
  caption?: string
}) {
  const length = (w - 22) / 13
  return (
    <Hit
      onPick={onPick}
      title={caption || [title, subtitle].filter(Boolean).join(' · ')}
      className={cx('plot-node', state && verdicts[state].tone, active && 'selected')}
    >
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={9}
        fill={state ? 'var(--wash)' : 'var(--surface)'}
        stroke={active ? 'var(--accent)' : state ? 'var(--ink)' : 'var(--border)'}
        strokeWidth={active ? 2 : 1}
      />
      <text
        x={x + w / 2}
        y={y + h / 2 + (subtitle ? -5 : 5)}
        textAnchor="middle"
        style={{ fill: state ? 'var(--tone)' : 'var(--text)', fontWeight: 600 }}
      >
        {shorten(title, length)}
      </text>
      {subtitle && (
        <text className="svg-muted" x={x + w / 2} y={y + h / 2 + 15} textAnchor="middle">
          {shorten(subtitle, length * 1.15)}
        </text>
      )}
    </Hit>
  )
}
/** 需要按时刻查看时保留场景与版本选择。 */
export function ChartTools({
  version = true,
  scene = true,
  children,
}: {
  version?: boolean
  scene?: boolean
  children?: ReactNode
}) {
  return (
    <div className="control-row row spread wrap">
      {scene && <SceneSwitch />}
      <div className="row wrap">
        {children}
        {version && <VersionSwitch />}
      </div>
    </div>
  )
}
/** 选中点后的原值与跳转，读者不用从曲线高度猜读数。 */
export function PointInfo({ expected = true, showResults = true }: { expected?: boolean; showResults?: boolean }) {
  const { review: r, frame: f, scene: s, cursor: c, select } = useSelection()
  const rows = [c.left, c.right].map((id) => r.versions.find((v) => v.id === id)!)
  return (
    <div className="point-info">
      <div className="row wrap spread">
        <div className="row wrap">
          <Badge state={verdict(f, c.left, c.right)} label={directional(r, c, verdict(f, c.left, c.right))} />
          <strong>
            {s.label} · {f.index + 1} {f.label}
          </strong>
          {f.event && <code>{f.event}</code>}
        </div>
        <Button compact className="link" onClick={() => select({ view: 'compare', mode: 'versions' })}>
          打开对照 <ArrowUpRight size={14} />
        </Button>
      </div>
      {showResults && (
        <div className="readings">
          {rows.map((v) => (
            <div key={v.id}>
              <span className="row wrap">
                <strong>{v.label}</strong>
                <CheckBadge state={check(f, v.id)} />
              </span>
              <p>{display(f.values[v.id], f.unit)}</p>
            </div>
          ))}
        </div>
      )}
      {expected && <Expected frame={f} />}
    </div>
  )
}
/** 仅为当前结果存在的数据提供跳转。 */
export function TurnTo({ view, children }: { view: string; children: ReactNode }) {
  const { select } = useSelection()
  return (
    <Button compact kind="border" onClick={() => select({ view })}>
      {children}
      <ChevronRight size={13} />
    </Button>
  )
}
