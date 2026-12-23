import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Braces,
  ChevronLeft,
  ChevronRight,
  FileCode2,
  Focus,
  GitBranch,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  ScanEye,
  Workflow,
} from 'lucide-react'
import type { CodeChange, CodeLink, CodeStructure, CodeSymbol, DataFlow, DataHop } from '../core/types'
import { changeText, classDiagram, neighbours, sequenceDiagram } from '../core/structure'
import type { ArrowBox, Box, Diagram } from '../core/structure'
import { useReport } from '../ui/host'
import { Button, IconButton, cx, Segmented, Select } from '../ui/atoms'
import { Guide, flowSample } from './guide'

/** 将布局的中心点转为同一坐标系里的可点击区域。 */
function place(box: Box) {
  return { left: box.x - box.width / 2, top: box.y - box.height / 2, width: box.width, height: box.height }
}
/** 保留原名。方法已有参数时直接显示签名。 */
function signature(name: string) {
  return name.includes('(') ? name : name + '()'
}
/** 类图的符号类型跟随源语言，组件和函数保留真实身份。 */
function SymbolTitle({ node }: { node: CodeSymbol }) {
  return (
    <span className="symbol-head">
      <span>
        <span>{node.caption || node.kind}</span>
        {node.change && <mark className={node.change}>{changeText[node.change]}</mark>}
      </span>
      <b>{node.name}</b>
    </span>
  )
}
/** 为成员分类，字段与操作保持日常代码写法。 */
function Members({ node, compact = false }: { node: CodeSymbol; compact?: boolean }) {
  const fields = node.fields || [],
    methods = node.methods || []
  if (!(fields.length || methods.length)) return null
  return (
    <span className="symbol-members">
      {[fields, methods].map((names, k) =>
        names.length ? (
          <span key={k} className="member-block">
            {(compact ? names.slice(0, 1) : names).map((s) => (
              <span key={s} className="member-name">
                <i>{k ? 'ƒ' : '·'}</i>
                <code>{k ? signature(s) : s}</code>
                {compact && names.length > 1 && <small>+{names.length - 1}</small>}
              </span>
            ))}
          </span>
        ) : null,
      )}
    </span>
  )
}
/** 使用真实折点绕过节点，在边末端画箭头，单独加宽透明点击区。 */
function Connector({
  box,
  active,
  fade,
  tone,
  choose,
  uid,
}: {
  box: ArrowBox
  active: boolean
  fade: boolean
  tone: string
  choose: () => void
  uid: string
}) {
  const points = box.points.map((p) => p.x + ',' + p.y).join(' ')
  const key = uid + '-' + box.index
  return (
    <g className={cx('schema-arrow', tone, active && 'active', fade && 'fade')} onClick={choose}>
      <defs>
        <marker
          id={key}
          viewBox="0 0 10 10"
          refX={9}
          refY={5}
          markerWidth={7}
          markerHeight={7}
          orient="auto-start-reverse"
        >
          <path d="M0 0L10 5L0 10L2 5Z" fill="var(--stroke)" />
        </marker>
      </defs>
      <polyline
        stroke="var(--stroke)"
        fill="none"
        points={points}
        strokeWidth={active ? 2.35 : 1.6}
        strokeDasharray={tone === 'removed' ? '6 4' : undefined}
        markerEnd={'url(#' + key + ')'}
      />
      <polyline points={points} stroke="transparent" strokeWidth={15} fill="none" />
    </g>
  )
}
type ChooseNode = (id: string) => void
type ChooseEdge = (n: number) => void

/** 共享的可缩放画布。序列图只把路径中出现的对象放到横轴。 */
function Canvas({
  diagram,
  flow,
  current,
  selected,
  chooseNode,
  chooseEdge,
  scale,
  compact,
}: {
  diagram: Diagram
  flow?: DataFlow
  current: number
  selected?: string
  chooseNode: ChooseNode
  chooseEdge: ChooseEdge
  scale: number
  compact: boolean
}) {
  const uid = 'edge' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const { width, height, nodes, arrows } = diagram
  const highlighted = arrows.filter((b) =>
    current ? b.index === current : selected && [b.link.from, b.link.to].includes(selected),
  )
  const connected = new Set(highlighted.flatMap((b) => [b.link.from, b.link.to]))
  /** 选中线仍保留移除和问题的颜色。 */
  function tone(b: ArrowBox) {
    return (b.link as DataHop).issue ? 'issue' : b.link.change || 'context'
  }
  return (
    <div className="schema-size" style={{ width: Math.ceil(width * scale), height: Math.ceil(height * scale) }}>
      <div
        className={cx('schema-content', !!flow && 'sequence')}
        style={{ width, height, transform: 'scale(' + scale + ')' }}
      >
        {flow &&
          arrows.map((b) => (
            <button
              key={b.index}
              className={cx('sequence-band', tone(b), current === b.index && 'picked')}
              style={{ top: 96 + (b.index - 1) * 72 }}
              onClick={() => chooseEdge(b.index)}
              aria-label={'查看传递第 ' + b.index + ' 步'}
            >
              <span>{b.index}</span>
            </button>
          ))}
        <svg width={width} height={height} aria-hidden="true">
          {flow &&
            nodes.map((n) => (
              <line
                key={n.node.id}
                x1={n.x}
                x2={n.x}
                y1={86}
                y2={height - 17}
                stroke="var(--muted-mark)"
                strokeDasharray="4 5"
              />
            ))}
          {arrows.map((b) => (
            <Connector
              key={b.index}
              uid={uid}
              box={b}
              active={highlighted.includes(b)}
              fade={!flow && !!current && current !== b.index}
              tone={tone(b)}
              choose={() => chooseEdge(b.index)}
            />
          ))}
        </svg>
        {arrows.map((b) => (
          <button
            key={b.index}
            type="button"
            className={cx(
              'schema-label',
              tone(b),
              highlighted.includes(b) && 'lit',
              current === b.index && 'picked',
            )}
            style={place(b)}
            onClick={() => chooseEdge(b.index)}
            aria-pressed={current === b.index}
            aria-label={[b.index, b.caption, b.link.label].filter(Boolean).join(' · ')}
            title={b.link.label}
          >
            {b.caption && <strong>{b.caption}</strong>}
            <span>{b.link.label}</span>
          </button>
        ))}
        {nodes.map((box) => {
          const n = box.node
          return (
            <button
              key={n.id}
              type="button"
              data-symbol={n.id}
              aria-label={n.kind + ' ' + n.name}
              title={n.name + (n.role ? ' · ' + n.role : '')}
              style={place(box)}
              className={cx(
                'schema-symbol',
                n.change || 'context',
                !flow && !current && n.id === selected && 'picked',
                connected.has(n.id) && 'connected',
              )}
              onClick={() => chooseNode(n.id)}
            >
              <SymbolTitle node={n} />
              {!flow && <Members node={n} compact={compact} />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
/** 打开节点、调用点或具体数据变换引用的那一段源码。 */
function SourceButton({ id, label }: { id?: string; label?: string }) {
  const { review: r, select } = useReport()
  const src = r.sources.find((s) => s.id === id)
  if (!src) return null
  const line = src.focus?.[0] || src.start
  const before = src.version === r.versions[0]?.id
  return (
    <button
      className="schema-source"
      title={src.path + ' · ' + (src.note || '')}
      onClick={() =>
        select({ view: 'C05', source: src.id, file: src.path, line, side: before ? 'left' : 'right' })
      }
    >
      <FileCode2 size={15} />
      <span>
        {label || (before ? '改动前' : '查看源码')}
        <code>
          {src.path.split('/').at(-1)} · L{line}
        </code>
      </span>
      <ArrowUpRight size={14} />
    </button>
  )
}
/** 同时给出业务角色和代码原名，让读者在两种视图之间能认出同一个对象。 */
function Actor({ data, id }: { data: CodeStructure; id: string }) {
  const node = data.nodes.find((n) => n.id === id)
  return (
    <span>
      {node?.caption || node?.kind}
      <code>{node?.name}</code>
    </span>
  )
}
/** 显示调用者和被调用者，点击端点回到它在类图中的位置。 */
function Endpoints({ data, link, chooseNode }: { data: CodeStructure; link: CodeLink; chooseNode: ChooseNode }) {
  return (
    <div className="schema-ends">
      {[link.from, link.to].map((id, i) => (
        <div key={i}>
          {i === 1 ? <ArrowDownRight size={16} /> : <span>从</span>}
          <button onClick={() => chooseNode(id)}>
            <Actor data={data} id={id} />
          </button>
        </div>
      ))}
    </div>
  )
}
/** 已选符号的所有上下游与适用的场景，编辑者不用为每个节点重复填写这些关系。 */
function SymbolDetails({
  data,
  node,
  chooseEdge,
  chooseFlow,
}: {
  data: CodeStructure
  node: CodeSymbol
  chooseEdge: ChooseEdge
  chooseFlow: (f: DataFlow) => void
}) {
  const links = neighbours(data, node.id)
  const flows = data.flows.filter((f) => f.steps.some((s) => s.from === node.id || s.to === node.id))
  return (
    <>
      <SymbolTitle node={node} />
      {node.caption && <span className="subtle">{node.kind}</span>}
      {node.role && <p>{node.role}</p>}
      <SourceButton id={node.source} />
      <SourceButton id={node.beforeSource} label="改动前" />
      <Members node={node} />
      {flows.length > 0 && (
        <div className="schema-list">
          <b>相关数据流</b>
          {flows.map((f) => (
            <button key={f.id} onClick={() => chooseFlow(f)}>
              <Workflow size={15} />
              <span>{f.question || f.label}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
      {[false, true].map((incoming) => {
        const subset = links.filter(({ link }) => (incoming ? link.to === node.id : link.from === node.id))
        return subset.length > 0 ? (
          <div className="schema-list" key={String(incoming)}>
            <b>
              {incoming ? '谁依赖它' : '它依赖谁'} · {subset.length}
            </b>
            {subset.map(({ link, index }) => (
              <button key={index} onClick={() => chooseEdge(index)}>
                <small className={link.change}>{link.label}</small>
                <Actor data={data} id={incoming ? link.from : link.to} />
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        ) : null
      })}
    </>
  )
}
/** 对比具体数据在两个版本中的去向。实测入口与源码推导明确分离。 */
function LinkDetails({
  data,
  link,
  flow,
  current,
  chooseEdge,
  chooseNode,
}: {
  data: CodeStructure
  link: DataHop
  flow?: DataFlow
  current: number
  chooseEdge: ChooseEdge
  chooseNode: ChooseNode
}) {
  const { review: r, select } = useReport()
  const outcome = flowSample(r, flow)
  const stage = flow?.stages?.find((s) => s.hop === current)
  return (
    <>
      {flow ? (
        <div className="sequence-arrows">
          <IconButton
            icon={ChevronLeft}
            label="上一步传递"
            disabled={current <= 1}
            onClick={() => chooseEdge(current - 1)}
          />
          <b>
            第 {current} / {flow.steps.length} 步
          </b>
          <IconButton
            icon={ChevronRight}
            label="下一步传递"
            disabled={current === flow.steps.length}
            onClick={() => chooseEdge(current + 1)}
          />
        </div>
      ) : (
        <div className="row">
          <GitBranch size={15} />
          静态依赖 {link.change && <mark className={link.change}>{changeText[link.change]}</mark>}
        </div>
      )}
      <strong className={cx('schema-summary', !!link.issue && 'issue')}>
        {link.issue ? '问题 · ' : ''}
        {stage?.value || link.label}
      </strong>
      <Endpoints data={data} link={link} chooseNode={chooseNode} />
      {link.before && (
        <div className="schema-delta">
          <span>改动前</span>
          <p>{link.before}</p>
        </div>
      )}
      {(link.detail || link.note) && (
        <div className="schema-delta">
          {link.before && <span>MR 版本</span>}
          <p>{link.detail || link.note}</p>
        </div>
      )}
      <SourceButton id={link.source} />
      {outcome && (
        <button className="schema-sample" onClick={() => select(outcome.position)}>
          <ScanEye size={17} />
          <span>
            查看实测
            <small>
              {outcome.scene.label} · {outcome.frame.label}
            </small>
          </span>
          <ArrowRight size={15} />
        </button>
      )}
      {flow && (
        <div className="schema-list">
          <b>传递顺序</b>
          {flow.steps.map((s, i) => (
            <button
              className={cx(!!s.issue && 'issue')}
              aria-current={i + 1 === current ? 'step' : undefined}
              key={i}
              onClick={() => chooseEdge(i + 1)}
            >
              <small>{i + 1}</small>
              <span>{flow.stages?.find((t) => t.hop === i + 1)?.label || s.label}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
/** 同一关系图可从源码、发现、采样或链接进入。选择写入定位，缩放和拖动只影响当前窗口。 */
export function Structure({ data }: { data: CodeStructure }) {
  const { cursor: c, select } = useReport()
  const canvas = useRef<HTMLDivElement>(null)
  const aside = useRef<HTMLElement>(null)
  const [space, setSpace] = useState(880)
  const [height, setHeight] = useState(570)
  const [zoom, setZoom] = useState(0)
  const [full, setFull] = useState(false)
  const [compact, setCompact] = useState(true)
  const [local, setLocal] = useState(false)
  const map = c.map || 'classes'
  const path = data.flows.find((f) => f.id === c.flow)
  const flow = map !== 'classes' ? path : undefined
  const node = data.nodes.find((n) => n.id === c.symbol) || data.nodes[0]!
  const current = flow ? c.hop || 1 : c.edge || 0
  const link = (flow ? flow.steps : data.links)[current - 1]
  const nearest =
    path || data.flows.find((f) => f.steps.some((s) => s.to === node.id || s.from === node.id)) || data.flows[0]
  const focus = local ? node.id : ''
  const diagram = useMemo(() => {
    if (flow) return sequenceDiagram(data, flow)
    const ids = focus
      ? [focus, ...neighbours(data, focus).flatMap(({ link: e }) => [e.from, e.to])]
      : data.nodes.map((n) => n.id)
    return classDiagram(data, new Set(ids), !compact, space)
  }, [data, flow, focus, compact, space])
  const auto = Math.max(0.74, Math.min(1.08, (space - 2) / diagram.width, (height - 2) / diagram.height))
  const scale = zoom || auto
  useLayoutEffect(() => {
    const el = canvas.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      setSpace(Math.max(1, el.clientWidth))
      setHeight(Math.max(1, el.clientHeight))
    })
    observer.observe(el)
    setSpace(el.clientWidth)
    return () => observer.disconnect()
  }, [map])
  useEffect(() => {
    /** 放大阅读时可随时退出。 */
    function key(evt: KeyboardEvent) {
      if (evt.key === 'Escape') setFull(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useLayoutEffect(() => {
    // 只滚动画布本身，避免点击一条关系后把顶部工具栏带出视口。
    const box = canvas.current
    if (!box) return
    const picked = current
      ? diagram.arrows.find((b) => b.index === current)
      : diagram.nodes.find((n) => n.node.id === node.id)
    if (!picked) return
    const x = picked.x * scale,
      y = picked.y * scale
    if (
      x - (picked.width * scale) / 2 < box.scrollLeft ||
      x + (picked.width * scale) / 2 > box.scrollLeft + box.clientWidth
    )
      box.scrollLeft = x - box.clientWidth / 2
    if (
      y - (picked.height * scale) / 2 < box.scrollTop ||
      y + (picked.height * scale) / 2 > box.scrollTop + box.clientHeight
    )
      box.scrollTop = y - box.clientHeight / 2
  }, [node, current, diagram, scale, map])
  useLayoutEffect(() => {
    aside.current?.scrollTo(0, 0)
  }, [current, node, flow])
  /** 选中符号时恢复类图，并保留局部关系筛选。 */
  function chooseNode(id: string) {
    if (flow) setZoom(0)
    select({ map: 'classes', symbol: id, edge: undefined })
  }
  /** 两种箭头都能精确定位，序号以 1 开始。 */
  function chooseEdge(i: number) {
    select(flow ? { hop: i } : { edge: i })
  }
  /** 从问题处打开数据流，顺序导航可以回到输入。 */
  function chooseFlow(path: DataFlow, kind: 'guide' | 'sequence' = 'guide', hop?: number) {
    setZoom(0)
    setLocal(false)
    if (kind === 'guide') setFull(false)
    select({ map: kind, flow: path.id, hop, edge: undefined, symbol: undefined })
  }
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  /** 鼠标拖动留白，触屏沿用系统平移。 */
  function dragStart(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as Element).closest('button,polyline')) return
    const box = e.currentTarget
    pan.current = { x: e.clientX, y: e.clientY, left: box.scrollLeft, top: box.scrollTop }
    box.setPointerCapture(e.pointerId)
  }
  /** 更新本次拖动的视口。 */
  function dragMove(e: PointerEvent<HTMLDivElement>) {
    const v = pan.current
    if (!v || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    e.currentTarget.scrollTo(v.left + v.x - e.clientX, v.top + v.y - e.clientY)
  }
  return (
    <div className={cx('structure', full && 'structure-full')}>
      <div className="control-row row spread wrap schema-controls">
        <div className="row wrap">
          {nearest && (
            <Segmented
              label="关系图类型"
              options={
                [
                  [
                    'guide',
                    <>
                      <Workflow size={15} />
                      看过程
                    </>,
                  ],
                  [
                    'classes',
                    <>
                      <GitBranch size={15} />
                      类图
                    </>,
                  ],
                  ['sequence', <>时序图</>],
                ] as const
              }
              current={map}
              select={(v) => (v === 'classes' ? chooseNode(link?.from || node.id) : chooseFlow(nearest, v, c.hop))}
            />
          )}
          {flow ? (
            <div className="flow-picker">
              <span aria-hidden="true">{flow.question || flow.label}</span>
              <Select
                value={flow.id}
                label="选择数据流"
                options={data.flows.map((f) => [f.id, f.question || f.label])}
                onChange={(id) =>
                  chooseFlow(
                    data.flows.find((f) => f.id === id)!,
                    map === 'sequence' ? 'sequence' : 'guide',
                  )
                }
              />
            </div>
          ) : (
            <Select
              value={node.id}
              label="定位代码符号"
              options={data.nodes.map((n) => [n.id, (n.caption ? n.caption + ' · ' : '') + n.name])}
              onChange={chooseNode}
            />
          )}
        </div>
        {map !== 'guide' && (
          <div className="row wrap schema-tools">
            {!flow && (
              <>
                <Button
                  compact
                  kind={local ? 'soft' : 'plain'}
                  aria-pressed={local}
                  onClick={() => {
                    setLocal(!local)
                    chooseNode(node.id)
                    setZoom(0)
                  }}
                >
                  <Focus size={15} />
                  只看相邻
                </Button>
                <Button compact aria-pressed={!compact} onClick={() => setCompact(!compact)}>
                  <Braces size={15} />
                  {compact ? '展开成员' : '精简成员'}
                </Button>
              </>
            )}
            <IconButton label="缩小图" icon={Minus} onClick={() => setZoom(Math.max(0.3, scale / 1.2))} />
            <Button compact title="适应宽度" onClick={() => setZoom(0)}>
              {Math.round(scale * 100)}%
            </Button>
            <IconButton label="放大图" icon={Plus} onClick={() => setZoom(Math.min(2.4, scale * 1.2))} />
            <IconButton
              label={full ? '退出大图' : '放大阅读'}
              icon={full ? Minimize2 : Maximize2}
              onClick={() => {
                setFull(!full)
                setZoom(0)
              }}
            />
          </div>
        )}
      </div>
      {map === 'guide' && flow ? (
        <Guide
          data={data}
          flow={flow}
          current={current}
          key={flow.id}
          chooseEdge={chooseEdge}
          chooseNode={chooseNode}
          showSequence={(hop) => chooseFlow(flow, 'sequence', hop)}
        />
      ) : (
        <div className="schema-body">
          <div className="schema-main">
            <div className="schema-legend">
              {flow ? (
                <>
                  <span>按源码梳理 · {flow.steps.length} 步</span>
                  {flow.steps.some((s) => s.issue) && <span className="issue">问题位置</span>}
                </>
              ) : (
                <>
                  <span>
                    {diagram.nodes.length} 个符号 · {diagram.arrows.length} 条依赖
                  </span>
                  {(['modified', 'added', 'removed'] as CodeChange[])
                    .filter(
                      (k) => data.nodes.some((n) => n.change === k) || data.links.some((e) => e.change === k),
                    )
                    .map((k) => (
                      <span key={k} className={k}>
                        {changeText[k]}
                      </span>
                    ))}
                  <span className="context">上下文</span>
                </>
              )}
            </div>
            <div
              className="schema-viewport"
              ref={canvas}
              onPointerDown={dragStart}
              onPointerMove={dragMove}
              onLostPointerCapture={() => {
                pan.current = null
              }}
            >
              <Canvas
                diagram={diagram}
                flow={flow}
                current={current}
                selected={node.id}
                scale={scale}
                chooseEdge={chooseEdge}
                chooseNode={chooseNode}
                compact={compact}
              />
            </div>
          </div>
          <aside className="schema-inspector" aria-label="关系详情" ref={aside}>
            {link ? (
              <LinkDetails {...{ data, link, flow, current, chooseEdge, chooseNode }} />
            ) : (
              <SymbolDetails {...{ data, node, chooseEdge, chooseFlow }} />
            )}
          </aside>
        </div>
      )}
    </div>
  )
}
