import { ArrowRight, ChevronRight, Maximize2, MoveRight } from 'lucide-react'
import { equal, check, display, firstDifference, plain } from '../core/engine'
import { imageOf } from '../core/normalize'
import type { Frame, Review, Scene, Value, Version } from '../core/types'
import { Boundary, Button, CheckBadge, cx, DataValue } from '../ui/atoms'
import { useHost } from '../ui/host'

/** 带图片的步骤始终以采集时的原始坐标画定位框。 */
export function Screenshot({
  review,
  frame,
  version,
  marked = true,
}: {
  review: Review
  frame: Frame
  version: Version
  marked?: boolean
}) {
  const host = useHost()
  const uri = imageOf(review, frame.images?.[version.id])
  if (!uri) return <div className="no-shot">缺少截图，以下显示可用记录。</div>
  const regions = frame.regions?.[version.id]
  const title = version.label + ' · ' + frame.label
  return (
    <button
      type="button"
      className="image-button"
      aria-label={'放大原图 · ' + title}
      title="查看未标注的原始截图"
      onClick={() => host.show({ id: 'zoom', uri, label: title })}
    >
      <img src={uri} alt={title + ' 原始画面'} />
      {marked &&
        Array.isArray(regions) &&
        regions.map((b, i) => (
          <i
            key={i}
            className={'region ' + check(frame, version.id)}
            aria-label={b.label}
            style={{
              top: b.y * 100 + '%',
              left: b.x * 100 + '%',
              height: b.height * 100 + '%',
              width: b.width * 100 + '%',
            }}
          />
        ))}
      <span className="magnifier">
        <Maximize2 size={14} />
      </span>
    </button>
  )
}
/** 只在同一键下比较，不把位置互换解释为数据丢失。 */
function FieldsResult({ value, expected }: { value: Record<string, Value>; expected?: Value }) {
  const keys = Object.keys(value)
  const ref = expected && typeof expected === 'object' && !Array.isArray(expected) ? expected : {}
  for (const k of Object.keys(ref)) if (!keys.includes(k)) keys.push(k)
  return keys.length ? (
    <dl className="object-results">
      {keys.map((k) => {
        const mismatch = Object.hasOwn(ref, k) && !equal(value[k], ref[k])
        return (
          <div key={k} className={cx(mismatch && 'mismatch')}>
            <dt>{k}</dt>
            <dd>
              <DataValue value={value[k]} />
              {mismatch && <small>预期 {plain(ref[k])}</small>}
            </dd>
          </div>
        )
      })}
    </dl>
  ) : (
    <span>空对象</span>
  )
}
/** 列表按可见顺序编号，顺序不同的项保留明确提示。 */
export function Sequence({ values, expected }: { values: Value[]; expected?: Value }) {
  return values.length ? (
    <ol className="sequence">
      {values.map((v, i) => {
        const different = Array.isArray(expected) && !equal(expected[i], v)
        return (
          <li key={i} className={cx(different && 'mismatch')}>
            <span>{i + 1}</span>
            <DataValue value={v} />
          </li>
        )
      })}
    </ol>
  ) : (
    <span>空列表</span>
  )
}
/** 字段、列表、数值和文字都能在没有扩展时直接显示。 */
export function StandardValue({ value, expected, unit }: { value: Value; expected?: Value; unit?: string }) {
  if (Array.isArray(value)) return <Sequence values={value} expected={expected} />
  if (value !== null && typeof value === 'object') return <FieldsResult value={value} expected={expected} />
  if (typeof value === 'number')
    return (
      <div className="number-result">
        <strong>{value.toLocaleString('zh-CN', { maximumFractionDigits: 12 })}</strong>
        <span>{unit}</span>
        {typeof expected === 'number' && expected !== value && (
          <small>
            比预期{value < expected ? '少' : '多'} {Number(Math.abs(value - expected).toPrecision(10))} {unit}
          </small>
        )}
      </div>
    )
  return (
    <div className={cx('text-result', plain(value).length > 48 && 'long')}>
      <DataValue value={value} />
    </div>
  )
}
/** 图片与原始结果在同一位置对照，业务扩展失败时自动回到原始字段。 */
export function Result({
  review,
  scene,
  frame,
  version,
  compact = false,
  marked = true,
  hideImage = false,
  raw = false,
}: {
  review: Review
  scene: Scene
  frame: Frame
  version: Version
  compact?: boolean
  marked?: boolean
  hideImage?: boolean
  raw?: boolean
}) {
  const { extensions } = useHost()
  const value = frame.values[version.id]
  const image = !hideImage && frame.images?.[version.id]
  const expected = frame.policy === 'observe' ? undefined : frame.expected
  const renderer = scene.renderer || review.renderer
  const Custom = extensions.find((item) => item.id === renderer)?.result
  const normal =
    value !== undefined ? (
      <StandardValue value={value} expected={expected} unit={frame.unit} />
    ) : (
      <div className="no-shot">此版本没有该步记录</div>
    )
  return (
    <div className={cx('result', compact && 'mini', image && 'photo-result')}>
      {image && (
        <div className="image-canvas">
          <Screenshot review={review} version={version} frame={frame} marked={marked} />
        </div>
      )}
      {image && Array.isArray(value) && value.every((item) => typeof item === 'string') ? (
        <div className="inline-order">
          {value.map((x, i) => (
            <span key={i}>
              {i > 0 && <MoveRight size={13} />}
              {String(x)}
            </span>
          ))}
        </div>
      ) : (
        <div className="result-body">
          {Custom && !raw && value !== undefined ? (
            <Boundary label="自定义视图" fallback={normal} key={version.id + frame.id}>
              <Custom {...{ review, scene, frame, version, value, expected, compact }} />
            </Boundary>
          ) : (
            normal
          )}
        </div>
      )}
    </div>
  )
}
/** 每列显示当前版本、事件和证据入口。 */
export function Panel({
  review,
  scene,
  frame,
  version,
  marked,
  heading,
  raw = false,
}: {
  review: Review
  scene: Scene
  frame: Frame
  version: Version
  marked: boolean
  heading?: React.ReactNode
  raw?: boolean
}) {
  const { show } = useHost()
  return (
    <article className="result-panel">
      <div className="result-head">
        <div>
          {heading ?? (
            <>
              <strong>{version.label}</strong>
              <code>{version.sha?.slice(0, 8) || version.note}</code>
            </>
          )}
        </div>
        <CheckBadge state={check(frame, version.id)} />
      </div>
      <Result {...{ review, scene, frame, version, marked, raw }} />
      <div className="result-foot">
        <code title={frame.event}>{frame.event || frame.label}</code>
        <Button compact onClick={() => show({ id: 'inspect', version: version.id, step: frame.index })}>
          原始记录 <ChevronRight size={13} />
        </Button>
      </div>
    </article>
  )
}
/** 紧凑比较行，保留不相等时两个方向的值和完整文本提示。 */
export function MiniPair({ frame, left, right }: { frame: Frame; left: string; right: string }) {
  const a = display(frame.values[left], frame.unit),
    b = display(frame.values[right], frame.unit)
  const [first, second] = firstDifference(frame.values[left], frame.values[right], frame.unit)
  return (
    <div className="mini-pair" title={a + ' → ' + b}>
      <span>{first}</span>
      <ArrowRight size={14} />
      <span>{second}</span>
    </div>
  )
}
