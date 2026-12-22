import { createPortal } from 'react-dom'
import { useOptionalHost } from './host'
import { Component, useEffect, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, ErrorInfo, ReactNode } from 'react'
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  CircleDashed,
  CircleDot,
  CircleHelp,
  FileSearch,
  GitPullRequest,
  Minus,
  MoveRight,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { CheckState, Review, Value, Verdict } from '../core/types'
import {
  checkLabels,
  dominant,
  plain,
  points,
  reference,
  resultLabels,
  verdictOrder,
  verdicts,
} from '../core/engine'

/** 按约定排列类名。 */
export function cx(...parts: (string | undefined | null | false)[]) {
  return parts.filter(Boolean).join(' ')
}
/** 所有控件复用同一套大小、焦点和禁用表现。 */
export function Button({
  kind = 'plain',
  compact = false,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: 'solid' | 'plain' | 'border' | 'soft' | 'danger'
  compact?: boolean
}) {
  return (
    <button type="button" className={cx('btn', kind, compact && 'compact', className)} {...rest}>
      {children}
    </button>
  )
}
/** 纯图标按钮也具备可读名称。 */
export function IconButton({
  icon: Icon,
  label,
  size = 16,
  className,
  ...props
}: { icon: LucideIcon; label: string; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <Button className={cx('icon-btn', className)} aria-label={label} title={label} {...props}>
      <Icon size={size} />
    </Button>
  )
}
/** 轻量空状态，保留下一步操作。 */
export function Empty({
  label,
  children,
  icon: Icon = FileSearch,
}: {
  label: string
  children?: ReactNode
  icon?: LucideIcon
}) {
  return (
    <div className="empty">
      <Icon size={26} />
      <strong>{label}</strong>
      {children}
    </div>
  )
}
/** 资料或扩展局部失败时保留外层导航、其他报告和具体错误提示。 */
export class Boundary extends Component<
  { children: ReactNode; label: string; fallback?: ReactNode },
  { message?: string }
> {
  state: { message?: string } = {}
  /** 在崩溃区块内说明失败位置。 */
  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) }
  }
  /** 在开发者工具里留下最小的组件定位信息。 */
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn(this.props.label, error.message, info.componentStack?.split('\n').slice(0, 3).join('\n'))
  }
  /** 扩展失败时显示标准数据。沿用宿主的 ReactNode，避免向旧版 React 写入新版专有类型。 */
  render(): ReactNode {
    if (!this.state.message) return this.props.children
    return (
      <div className="local-error">
        <p>
          <CircleAlert size={15} />
          {this.props.label}无法显示 · {this.state.message}
        </p>
        {this.props.fallback}
        <Button compact kind="border" onClick={() => this.setState({ message: undefined })}>
          重试这部分
        </Button>
      </div>
    )
  }
}
/** 有状态差异均有文字或形状，避免单靠颜色传达。 */
export const marks: Record<Verdict, LucideIcon> = {
  same: Check,
  fixed: ArrowUpRight,
  open: AlertCircle,
  regressed: ArrowDownRight,
  changed: CircleHelp,
  observe: CircleDot,
  missing: CircleDashed,
}
/** 根据判定状态显示统一的图标、颜色和文字，汇总时可另给短文案。 */
export function Badge({ state, summary = false, label }: { state: Verdict; summary?: boolean; label?: string }) {
  const meta = verdicts[state],
    Icon = marks[state]
  return (
    <span className={'badge ' + meta.tone}>
      <Icon size={13} />
      {label ?? (summary ? resultLabels[state] : meta.label)}
    </span>
  )
}
/** 报告的提示词与详情时刻共用同一判定。 */
export function Outcome({ review }: { review: Review }) {
  return review.scenes.length ? (
    <Badge state={dominant(points(review))} summary />
  ) : (
    <Badge state="missing" label="尚未取样" />
  )
}
/** 只看一列时展示与预期的关系，不将其误标成回归。 */
export function CheckBadge({ state }: { state: CheckState }) {
  const Icon =
    state === 'pass'
      ? CheckCircle2
      : state === 'fail'
        ? AlertCircle
        : state === 'unknown'
          ? CircleDashed
          : CircleDot
  return (
    <span className={'badge ' + { pass: 'teal', fail: 'red', unknown: 'muted', observe: 'blue' }[state]}>
      <Icon size={13} />
      {checkLabels[state]}
    </span>
  )
}
/** 分段比例条以采样时刻为单位，显示每种结果的精确数量。 */
export function Bar({ data }: { data: Record<Verdict, number> }) {
  const keys = verdictOrder.filter((k) => data[k])
  const t = keys.map((k) => verdicts[k].label + ' ' + data[k]).join('，') || '未采样'
  return (
    <span className="bar" role="img" title={t} aria-label={t}>
      {keys.map((k) => (
        <i key={k} className={verdicts[k].tone} style={{ flex: data[k] }} />
      ))}
    </span>
  )
}
/** MR 编号和仓库标识。 */
export function Identifier({ review: r, repo = true }: { review: Review; repo?: boolean }) {
  return (
    <span className="identifier">
      <GitPullRequest size={14} />
      {repo && <span>{r.repo.split('/').at(-1)}</span>}
      <b>{reference(r)}</b>
    </span>
  )
}
/** 单选组共享一致的选中态和读屏状态。 */
export function Segmented<T extends string>({
  options,
  current,
  select,
  label,
}: {
  options: readonly (readonly [T, ReactNode])[]
  current: T
  select: (v: T) => void
  label: string
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, name]) => (
        <button type="button" key={v} aria-pressed={current === v} onClick={() => select(v)}>
          {name}
        </button>
      ))}
    </div>
  )
}
/** 受控的原生下拉选择，窄屏支持系统选择器。 */
export function Select({
  value,
  options,
  label,
  onChange,
  className,
  disabled,
}: {
  value: string
  options: [string, string][]
  label: string
  onChange: (value: string) => void
  className?: string
  disabled?: boolean
}) {
  return (
    <div className={cx('select', className)}>
      <select
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        aria-label={label}
        title={label}
        disabled={disabled}
      >
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </div>
  )
}
/** 标签具有固定的分类颜色，用于列表与详情之间的交叉筛选。 */
export function Tag({
  name,
  group = '主题',
  onClick,
  active = false,
}: {
  name: string
  group?: string
  onClick?: () => void
  active?: boolean
}) {
  const cls = cx(
    'tag',
    group === '领域'
      ? 'area'
      : group === '改动'
        ? 'change'
        : group === '验证方式'
          ? 'method'
          : group === '我的标签'
            ? 'personal'
            : '',
    active && 'active',
  )
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} title={'筛选' + group + ' · ' + name}>
      {name}
      {active && <X size={12} />}
    </button>
  ) : (
    <span className={cls}>{name}</span>
  )
}
/** 用明确的标题、退出按钮和 Esc 提供原生模态交互。 */
export function Dialog({
  title,
  children,
  close,
  size = 'normal',
  footer,
}: {
  title: string
  children: ReactNode
  close: () => void
  size?: 'normal' | 'wide' | 'small' | 'photo'
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const host = useOptionalHost()
  const frame = host?.routing === 'memory' ? host.root.current : null
  useEffect(() => {
    const dialog = ref.current!
    const previous = document.activeElement as HTMLElement | null
    const behind = frame
      ? [...frame.children].filter(
          (x): x is HTMLElement => x instanceof HTMLElement && !x.contains(dialog) && !x.inert,
        )
      : []
    if (!dialog.open) {
      if (frame) dialog.show()
      else dialog.showModal()
    }
    behind.forEach((el) => (el.inert = true))
    dialog.querySelector<HTMLElement>('[data-focus]')?.focus()
    return () => {
      const restore = dialog.contains(document.activeElement) || document.activeElement === document.body
      dialog.close()
      behind.forEach((el) => (el.inert = false))
      if (frame && restore && previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [frame])
  const popup = (
    <dialog
      ref={ref}
      aria-label={title}
      className={'dialog ' + size}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        if (frame && e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          e.stopPropagation()
          close()
        }
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-shell">
        <div className="dialog-top">
          <h2>{title}</h2>
          <IconButton label="关闭" icon={X} onClick={close} />
        </div>
        <div className="dialog-inner">{children}</div>
        {footer && <div className="dialog-footer">{footer}</div>}
      </div>
    </dialog>
  )
  if (!frame) return popup
  return createPortal(
    <div
      className="dialog-layer"
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      {popup}
    </div>,
    frame,
  )
}
/** 展示嵌套值，长字段可展开，字符串严格按文本处理。 */
export function DataValue({ value, depth = 0 }: { value: Value | undefined; depth?: number }) {
  const [expand, setExpand] = useState(false)
  if (value === undefined) return <span className="muted-text">未记录</span>
  if (Array.isArray(value) && value.length && depth < 2)
    return (
      <div className="array">
        {value.map((v, i) => (
          <span key={i}>
            {i > 0 && <MoveRight size={13} />}
            <DataValue value={v} depth={depth + 1} />
          </span>
        ))}
      </div>
    )
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length && depth < 2)
    return <Fields data={value} depth={depth + 1} />
  const content = plain(value)
  return (
    <span className="field-value">
      {!expand && content.length > 220 ? content.slice(0, 210) + '…' : content}
      {content.length > 220 && (
        <Button compact className="link" onClick={() => setExpand(!expand)}>
          {expand ? '收起' : '展开'}
        </Button>
      )}
    </span>
  )
}
/** 可读键值清单。 */
export function Fields({ data, depth = 1 }: { data: Record<string, Value | undefined>; depth?: number }) {
  return (
    <dl className="fields">
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>
            <DataValue value={v} depth={depth} />
          </dd>
        </div>
      ))}
    </dl>
  )
}
/** 带作用域的空值占位。 */
export function Blank() {
  return (
    <span className="muted-text" aria-label="不适用">
      <Minus size={14} />
    </span>
  )
}
/** 生成本地下载，不向服务器发送内容。 */
export function download(filename: string, text: string, mime = 'text/plain;charset=utf-8') {
  const addr = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.download = filename.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
  a.href = addr
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(addr), 2000)
}
