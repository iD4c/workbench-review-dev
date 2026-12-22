import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ChartLine,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Columns2,
  Columns3,
  Focus,
  Layers,
  ListChecks,
  MessageSquarePlus,
  Pause,
  Play,
  RotateCcw,
  ScanEye,
  SkipBack,
  SquareCheckBig,
  Text,
} from 'lucide-react'
import {
  check,
  directional,
  isPrimary,
  needsAttention,
  verdict,
  verdicts,
  locateSource,
  pointKey,
  display,
  selectionsFor,
  equal,
} from '../core/engine'
import type { CompareMode, Frame, Scene } from '../core/types'
import { hasPair } from '../core/normalize'
import { Button, cx, DataValue, IconButton, Segmented, Select, CheckBadge, Fields, Badge } from '../ui/atoms'
import { useReport, useSelection } from '../ui/host'
import { Panel, StandardValue } from './result'

/** 按维度筛选场景。选择改变时由外层统一更新版本、步骤和依据。 */
export function SceneSwitch() {
  const { review: r, scene: s, cursor: c, select } = useSelection()
  const index = r.scenes.indexOf(s)
  const options = r.scenes.map((item, i): [string, string] => [
    item.id,
    String(i + 1).padStart(2, '0') + '   ' + item.label,
  ])
  /** 在同一份报告中跳到相邻场景。 */
  function choose(id: string) {
    select({ scene: id, ...(c.view === 'C09' ? { mode: 'moments' as const } : {}) })
  }
  return (
    <div className="scene-select">
      <Select className="scene" value={s.id} options={options} label="测试场景" onChange={choose} />
      <div className="scene-arrows">
        <IconButton
          icon={ChevronLeft}
          size={14}
          label="上一个场景"
          onClick={() => choose(r.scenes[index - 1]!.id)}
          disabled={index === 0}
        />
        <IconButton
          icon={ChevronRight}
          size={14}
          label="下一个场景"
          onClick={() => choose(r.scenes[index + 1]!.id)}
          disabled={index === r.scenes.length - 1}
        />
      </div>
    </div>
  )
}
/** 选择任意两个已采样版本，交换时两端始终不同。 */
export function VersionSwitch() {
  const { review, cursor: c, select } = useReport()
  const options = review.versions.map((v) => [v.id, v.label] as [string, string])
  return (
    <div className="versions">
      <Select value={c.left} options={options} label="对照基线" onChange={(left) => select({ left })} />
      <button aria-label="交换两个版本" title="交换版本" onClick={() => select({ left: c.right, right: c.left })}>
        <ArrowRight size={14} />
      </button>
      <Select value={c.right} options={options} label="目标版本" onChange={(right) => select({ right })} />
    </div>
  )
}
/** 事件播放是按采样顺序切换，不推测事件之间的时间。 */
export function Timeline() {
  const { review, scene, cursor, select } = useSelection()
  const { overlay, routing, root, preview } = useReport()
  const [playing, setPlaying] = useState(false)
  const [pace, setPace] = useState('1600')
  const active = useRef<HTMLButtonElement>(null)
  const atEnd = cursor.step === scene.frames.length - 1
  /** 从按钮或键盘精确定位，用户操作会暂停播放。 */
  function go(step: number) {
    setPlaying(false)
    select({ step }, true)
  }
  /** 从最后一步按播放时，回到开头。 */
  function toggle() {
    if (playing) {
      setPlaying(false)
      return
    }
    if (atEnd) select({ step: 0 }, true)
    setPlaying(true)
  }
  useEffect(() => {
    if (!playing) return
    if (atEnd || overlay) {
      setPlaying(false)
      return
    }
    const id = window.setTimeout(() => select({ step: cursor.step + 1 }, true), Number(pace))
    return () => window.clearTimeout(id)
  }, [playing, pace, cursor.step, atEnd, overlay, select])
  useEffect(() => {
    const current = active.current,
      box = current?.parentElement
    if (box && current) {
      const end = current.offsetLeft + current.offsetWidth
      if (current.offsetLeft < box.scrollLeft || end > box.scrollLeft + box.clientWidth)
        box.scrollLeft = current.offsetLeft - (box.clientWidth - current.offsetWidth) / 2
    }
  }, [cursor.step, scene.id])
  useEffect(() => {
    /** 只在非输入状态支持方向键，避免覆盖浏览器导航。 */
    function hotkey(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        root.current?.querySelector('dialog[open]') ||
        (routing === 'memory' && !root.current?.contains(e.target as Node))
      )
        return
      if (
        overlay ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as HTMLElement)?.closest?.('input,select,textarea,dialog,[contenteditable]')
      )
        return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        go(cursor.step + (e.key === 'ArrowRight' ? 1 : -1))
      }
    }
    if (preview) return
    window.addEventListener('keydown', hotkey)
    return () => window.removeEventListener('keydown', hotkey)
  })
  if (scene.frames.length < 2) return null
  return (
    <div className="timeline">
      <div className="transport">
        <IconButton icon={SkipBack} size={13} label="回到开头" disabled={!cursor.step} onClick={() => go(0)} />
        <IconButton
          icon={playing ? Pause : atEnd ? RotateCcw : Play}
          size={16}
          className="play"
          label={playing ? '暂停' : atEnd ? '重播' : '播放'}
          onClick={toggle}
        />
        <Select
          className="pace"
          value={pace}
          label="回放速度"
          options={[
            ['3200', '0.5×'],
            ['1600', '1×'],
            ['800', '2×'],
          ]}
          onChange={setPace}
        />
      </div>
      <div className="events" aria-label="事件顺序">
        {scene.frames.map((f, i) => {
          const v = verdict(f, cursor.left, cursor.right)
          return (
            <button
              type="button"
              ref={cursor.step === i ? active : null}
              key={f.id}
              onClick={() => go(i)}
              aria-current={cursor.step === i ? 'step' : undefined}
              aria-label={'第 ' + (i + 1) + ' 步 · ' + f.label + ' · ' + directional(review, cursor, v)}
              className={cx(
                'event-item',
                cursor.mode === 'moments' && i === cursor.peer && 'anchor',
                i < cursor.step && 'earlier',
              )}
              title={f.label + ' · ' + (f.event || '') + ' · ' + directional(review, cursor, v)}
            >
              <i className={verdicts[v].tone}>{i + 1}</i>
              <span>{f.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
/** 标有独立预期的结果直接展示期望值，未作约定的只标记观察。 */
export function Expected({ frame: f, indexed = false }: { frame: Frame; indexed?: boolean }) {
  const prefix = indexed ? '第 ' + (f.index + 1) + ' 步' : ''
  return f.policy === 'observe' || f.expected === undefined ? (
    <span className="subtle">{prefix || '本步'}只记录现象，未指定预期。</span>
  ) : (
    <div className="expected-line">
      <span className="label">
        <ListChecks size={15} />
        {prefix}预期
      </span>
      {typeof f.expected === 'number' ? display(f.expected, f.unit) : <DataValue value={f.expected} />}
    </div>
  )
}
/** 查找实测标记框对应的坐标。如果两帧的坐标口径不同，跳过距离提示。 */
function distance(scene: Scene, first: Frame, second: Frame, version: string) {
  const a = first.metrics?.[version],
    b = second.metrics?.[version]
  const key = first.regions?.[version]?.[0]?.label + ' · 顶部 px'
  if (!a || !b || a[key] === undefined || b[key] === undefined || !scene.frames.includes(first)) return null
  const delta = b[key] - a[key]
  return (
    <span className="delta-label" title="相对测试窗口顶部，右图减左图">
      {key.split(' ·')[0]}{' '}
      {delta
        ? (delta > 0 ? '下移 ' : '上移 ') +
          Math.abs(delta)
            .toFixed(2)
            .replace(/\.?0+$/, '') +
          ' px'
        : '位置未变'}
    </span>
  )
}
/** 在查看当前数据的地方添加笔记、核对源代码、登记阅读进度。 */
export function ContextActions() {
  const { review: r, scene, frame, cursor: c, select } = useSelection()
  const { prefs, setPrefs, show } = useReport()
  const loc = locateSource(r, scene, frame)
  const k = pointKey(c),
    done = prefs.checked.includes(k),
    v = verdict(frame, c.left, c.right)
  const comments = prefs.notes.filter((n) => pointKey(n.position) === k).length
  return (
    <div className="context-actions">
      <div className="row">
        {loc && (
          <Button compact onClick={() => select({ view: 'C05', source: loc.id })}>
            <Code2 size={15} />
            关联代码
          </Button>
        )}
        <Button compact onClick={() => show({ id: 'annotate', position: c })}>
          <MessageSquarePlus size={15} />
          批注{comments ? ' · ' + comments : ''}
        </Button>
      </div>
      {isPrimary(r, c) && (needsAttention(v) || done) && (
        <Button
          kind={done ? 'soft' : 'border'}
          compact
          onClick={() =>
            setPrefs((p) => ({ ...p, checked: done ? p.checked.filter((x) => x !== k) : [...p.checked, k] }))
          }
        >
          {done ? <Check size={14} /> : <SquareCheckBig size={14} />}
          {done ? '已看' : '标为已看'}
        </Button>
      )}
    </div>
  )
}
/** 逐帧给出说明与原始输入，同一选择在其它视图中仍然可用。 */
export function SceneInfo() {
  const { scene, frame, review } = useSelection()
  const loc = locateSource(review, scene, frame)
  return (
    <div className="scene-info">
      <div className="row spread wrap">
        <div className="tags">
          {scene.tags.map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
        </div>
        <ContextActions />
      </div>
      {frame.note || scene.note ? <p>{frame.note || scene.note}</p> : null}
      {(scene.input !== undefined || loc) && (
        <details>
          <summary>测试输入与依据</summary>
          <div className="input-row">
            {scene.input !== undefined && <DataValue value={scene.input} />}
            {loc && (
              <div>
                <code>
                  {loc.path} · L{loc.start}
                </code>
                <p>{loc.note}</p>
              </div>
            )}
          </div>
        </details>
      )}
    </div>
  )
}
/** 主对照区复用统一的结果组件，并开放场景级的渲染扩展。 */
export function Compare({ fixedMode }: { fixedMode?: CompareMode }) {
  const { review: r, scene: s, frame: f, cursor: c, select } = useSelection()
  const h = useReport()
  const [marks, setMarks] = useState(true)
  const [raw, setRaw] = useState(false)
  const multi = r.versions.length > 2
  const options: [CompareMode, React.ReactNode][] = [
    [
      'versions',
      <>
        <Columns2 size={14} />
        两版对照
      </>,
    ],
  ]
  if (s.frames.length > 1)
    options.push([
      'moments',
      <>
        <ScanEye size={14} />
        两个时刻
      </>,
    ])
  if (multi)
    options.push([
      'all',
      <>
        <Columns3 size={14} />
        全部版本
      </>,
    ])
  const mode = fixedMode || c.mode
  const peer = s.frames[c.peer] ?? f
  const independent =
    mode === 'moments' && (f.policy !== peer.policy || f.unit !== peer.unit || !equal(f.expected, peer.expected))
  const selections = selectionsFor(r, c, mode)
  const slots = s.frames.map((x, i): [string, string] => [String(i), String(i + 1) + ' · ' + x.label])
  const image = selections.some(({ version, index }) => s.frames[index]?.images?.[version.id])
  const actual = verdict(f, c.left, c.right)
  const enabledLab = h.extensions.some((ext) => ext.id === r.extension?.id && ext.lab)
  /** 同一时刻不能用于前后对照时，自动选择下一步。 */
  function switchMode(next: CompareMode) {
    select({ mode: next, peer: next === 'moments' && c.step === c.peer ? (c.step + 1) % s.frames.length : c.peer })
  }
  if (mode === 'moments' && s.frames.length < 2)
    return (
      <div className="view-pad">
        <SceneSwitch />
        <p>此场景只有一条记录，可以改用两版对照。</p>
        <Button onClick={() => select({ view: 'compare', mode: 'versions' })}>比较两个版本</Button>
      </div>
    )
  return (
    <div className="compare">
      <div className="row spread wrap control-row">
        <SceneSwitch />
        {!fixedMode && options.length > 1 && (
          <Segmented label="比较方式" options={options} current={mode} select={switchMode} />
        )}
      </div>
      <div className="row spread wrap compare-options">
        <div className="row wrap">
          {mode === 'moments' || mode === 'expected' ? (
            <Segmented
              label="选择版本"
              options={r.versions.map((v) => [v.id, v.label])}
              current={c.right}
              select={(right) => select({ right })}
            />
          ) : mode === 'all' ? (
            <span className="subtle">
              {f.label} · 共 {r.versions.length} 个版本
            </span>
          ) : (
            <VersionSwitch />
          )}
          {mode === 'versions' && <Badge state={actual} label={directional(r, c, actual)} />}
        </div>
        <div className="row wrap">
          {mode === 'moments' && distance(s, f, peer, c.right)}
          {enabledLab && (
            <Button compact onClick={() => select({ view: 'E04' })}>
              <ChartLine size={14} />
              改变参数
            </Button>
          )}
          {mode === 'versions' && hasPair(r, f, c.left, c.right) && (
            <Button compact onClick={() => select({ view: 'E02' })}>
              <Layers size={14} />
              叠图对照
            </Button>
          )}
          {image && selections.some(({ version, index }) => s.frames[index]?.regions?.[version.id]?.length) && (
            <Button compact kind={marks ? 'soft' : 'plain'} aria-pressed={marks} onClick={() => setMarks(!marks)}>
              <Focus size={14} />
              标注
            </Button>
          )}
          {(r.renderer || s.renderer) && (
            <Button compact kind={raw ? 'soft' : 'plain'} aria-pressed={raw} onClick={() => setRaw(!raw)}>
              <Text size={14} />
              原始值
            </Button>
          )}
        </div>
      </div>
      <div
        className={cx('panels', mode === 'all' && 'all', image && 'has-image')}
        style={{ '--cols': mode === 'expected' ? 2 : selections.length } as React.CSSProperties}
      >
        {mode === 'expected' && (
          <article className="result-panel">
            <div className="result-head">
              <strong>独立预期</strong>
            </div>
            <div className="result-body">
              {f.expected === undefined || f.policy === 'observe' ? (
                '此步骤没有明确预期。'
              ) : (
                <StandardValue value={f.expected} unit={f.unit} />
              )}
            </div>
            <div className="result-foot">{s.note || '来自测试记录'}</div>
          </article>
        )}
        {selections.map(({ version: v, index }, i) => {
          const heading =
            mode === 'moments' ? (
              <Select
                label={i ? '右侧时刻' : '左侧时刻'}
                options={slots}
                value={String(index)}
                onChange={(n) => select(i ? { peer: +n } : { step: +n })}
              />
            ) : undefined
          return (
            <Panel
              key={v.id + i}
              frame={s.frames[index]!}
              scene={s}
              version={v}
              review={r}
              marked={marks}
              heading={heading}
              raw={raw}
            />
          )
        })}
      </div>
      <Timeline key={s.id} />
      {mode !== 'expected' && (
        <div className="under-results">
          <Expected frame={f} indexed={independent} />
          {independent && <Expected frame={peer} indexed />}
          {mode === 'moments' && <span className="subtle">播放仅推进左侧</span>}
        </div>
      )}
      <SceneInfo />
    </div>
  )
}
/** 对齐本时刻的所有字段，不依赖截图也能复核。 */
export function Inspect({ version, step }: { version?: string; step?: number }) {
  const { review, scene, cursor } = useSelection()
  const f = scene.frames[step ?? cursor.step]!
  const cols = review.versions.filter((v) => !version || version === v.id)
  return (
    <div className="inspector">
      {!version && (
        <>
          <SceneSwitch />
          <Timeline key={scene.id} />
        </>
      )}
      <div className="row wrap">
        <strong>{scene.label}</strong>
        <ArrowRight size={13} />
        <span>{f.label}</span>
        <code>{f.event}</code>
      </div>
      <Expected frame={f} />
      {scene.input !== undefined && (
        <details open>
          <summary>输入</summary>
          <DataValue value={scene.input} />
        </details>
      )}
      {cols.map((v) => (
        <div className="inspect-section" key={v.id}>
          <div className="row">
            <strong>{v.label}</strong>
            <CheckBadge state={check(f, v.id)} />
            <code>{v.sha?.slice(0, 8)}</code>
          </div>
          <Fields
            data={{ 结果: f.values[v.id], ...(f.detail?.[v.id] === undefined ? {} : { 记录: f.detail[v.id] }) }}
          />
          {f.metrics?.[v.id] && <Fields data={f.metrics[v.id]!} />}
        </div>
      ))}
    </div>
  )
}
