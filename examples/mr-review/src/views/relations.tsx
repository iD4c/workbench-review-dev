import { useState } from 'react'
import { ArrowUpRight, FileCode2 } from 'lucide-react'
import { check, checkLabels, directional, display, plain, points, verdict, verdicts } from '../core/engine'
import type { CheckState, Point, Verdict } from '../core/types'
import { Button, cx, DataValue, Empty, Select } from '../ui/atoms'
import { useReport, useSelection } from '../ui/host'
import { ChartTools, Arrow, curve, Hit, Node, Plot, PointInfo, shorten } from './plot'
import { Timeline, VersionSwitch } from './compare'
import { EvidenceRows } from './distribution'

const order: CheckState[] = ['pass', 'fail', 'observe', 'unknown']
const tones: Record<CheckState, Verdict> = {
  pass: 'fixed',
  fail: 'regressed',
  unknown: 'missing',
  observe: 'observe',
}
/** 基线与目标的判定两两归组，同一条记录在图中只流动一次。 */
export function flows(rows: Point[], left: string, right: string) {
  const groups = order
    .flatMap((from) =>
      order.map((to) => ({
        from,
        to,
        items: rows.filter((p) => check(p.frame, left) === from && check(p.frame, right) === to),
      })),
    )
    .filter((g) => g.items.length)
  const scale = 274 / Math.max(1, rows.length)
  /** 每列单独按流量累计，节点之间仅留足够的文字间距。 */
  function stack(end: 'from' | 'to') {
    let y = 56
    return order.flatMap((state) => {
      const size = groups.filter((g) => g[end] === state).reduce((n, g) => n + g.items.length, 0)
      if (!size) return []
      const node = { state, top: y, pointer: y, size, height: size * scale }
      y += node.height + 34
      return [node]
    })
  }
  const a = stack('from'),
    b = stack('to')
  const links = groups.map((g) => {
    const l = a.find((x) => x.state === g.from)!,
      r = b.find((x) => x.state === g.to)!
    const h = g.items.length * scale
    const link = { ...g, y1: l.pointer, y2: r.pointer, h, id: g.from + '-' + g.to }
    l.pointer += h
    r.pointer += h
    return link
  })
  return { a, b, links }
}
/** 从一条具名流向直接回查相应的行为记录。 */
function Sankey() {
  const { review: r, cursor: c } = useReport()
  const [id, setId] = useState('')
  const rows = points(r, c.left, c.right)
  const { a, b, links } = flows(rows, c.left, c.right)
  const current =
    links.find((x) => x.id === id) ??
    links.find((x) => x.from === 'pass' && x.to === 'fail') ??
    links.find((x) => x.from !== x.to) ??
    links[0]!
  const maxY = Math.max(a.at(-1)!.pointer, b.at(-1)!.pointer)
  return (
    <>
      <div className="control-row row wrap spread">
        <VersionSwitch />
        <small>每个时刻计一次 · 共 {rows.length} 次</small>
      </div>
      <Plot
        label="基线判定到目标判定的转移"
        height={maxY + 45}
        min={630}
        after="每条带子的宽度对应时刻数。点击一条带子展开明细。"
      >
        {[c.left, c.right].map((key, i) => (
          <text key={key} x={i ? 756 : 143} y={29} style={{ fontWeight: 600 }} textAnchor={i ? 'start' : 'end'}>
            {r.versions.find((v) => v.id === key)?.label}
          </text>
        ))}
        {links.map((g) => {
          const chosen = g.id === current.id,
            from = g.y1,
            to = g.y2,
            h = g.h
          const d =
            curve(163, from, 737, to) +
            ' L737 ' +
            (to + h) +
            ' C450 ' +
            (to + h) +
            ' 450 ' +
            (from + h) +
            ' 163 ' +
            (from + h) +
            ' Z'
          const v = g.items[0]!.verdict
          return (
            <Hit
              key={g.id}
              className={verdicts[v].tone}
              title={checkLabels[g.from] + ' → ' + checkLabels[g.to] + ' · ' + g.items.length}
              onPick={() => setId(g.id)}
            >
              <path
                fill="var(--ink)"
                fillOpacity={chosen ? 0.82 : 0.31}
                d={d}
                stroke={chosen ? 'var(--tone)' : 'none'}
                strokeWidth={1}
              />
            </Hit>
          )
        })}
        {[a, b].map((list, i) =>
          list.map((g) => (
            <g key={i + g.state} className={verdicts[tones[g.state]].tone}>
              <rect x={i ? 737 : 150} y={g.top} width={13} height={g.height} rx={2} fill="var(--ink)" />
              <text x={i ? 762 : 138} y={g.top + g.height / 2 + 5} textAnchor={i ? 'start' : 'end'}>
                {checkLabels[g.state]} · {g.size}
              </text>
            </g>
          )),
        )}
      </Plot>
      <div className="row wrap chips flow-picks">
        {links.map((g) => (
          <button className={cx(current.id === g.id && 'active')} key={g.id} onClick={() => setId(g.id)}>
            <i className={'dot ' + verdicts[g.items[0]!.verdict].tone} />
            {checkLabels[g.from]} → {checkLabels[g.to]} <b>{g.items.length}</b>
          </button>
        ))}
      </div>
      <EvidenceRows rows={current.items} />
    </>
  )
}
/** 每个漏斗阶段都是上一阶段的真子集或相等集合，允许反向查看未进入下一阶段的时刻。 */
function Funnel() {
  const { review: r, cursor: c } = useReport()
  const [index, setIndex] = useState(2)
  const [lost, setLost] = useState(true)
  const rows = points(r, c.left, c.right)
  const paired = rows.filter((p) => p.verdict !== 'missing')
  const known = paired.filter((p) => p.frame.expected !== undefined && p.frame.policy !== 'observe')
  const passed = known.filter((p) => check(p.frame, c.right) === 'pass')
  const stage = [
    { name: '实际采样', items: rows },
    { name: '两版都有记录', items: paired },
    { name: '有明确预期', items: known },
    { name: '目标版本符合', items: passed },
  ]
  const data = stage[index]!
  const next = stage[index + 1]
  const excluded = !!next && lost
  const list = excluded ? data.items.filter((p) => !next.items.includes(p)) : data.items
  return (
    <>
      <ChartTools scene={false} />
      <Plot
        label="可判定样本漏斗"
        height={325}
        min={570}
        after="只统计已采集的样本。每一步均从上一层继续筛选，不能用它推算未覆盖的需求。"
      >
        {stage.map((group, i) => {
          const n = group.items.length,
            prev = stage[i - 1]?.items.length
          const w = (n / rows.length) * 481,
            y = 22 + i * 75
          return (
            <Hit
              key={i}
              title={group.name + ' · ' + n + ' 项'}
              onPick={() => {
                setIndex(i)
                setLost(i < 3)
              }}
            >
              <text x={22} y={y + 31} style={{ fontWeight: i === index ? 650 : 400 }}>
                {group.name}
              </text>
              <rect
                x={431 - w / 2}
                y={y}
                width={Math.max(2, w)}
                height={52}
                rx={7}
                fill={index === i ? 'var(--primary)' : 'var(--teal-soft)'}
                stroke="var(--accent-line)"
              />
              <text
                x={431}
                y={y + 31}
                textAnchor="middle"
                style={{ fill: index === i && w > 60 ? 'white' : 'var(--text)', fontWeight: 650, fontSize: 16 }}
              >
                {n}
              </text>
              <text x={706} y={y + 31} textAnchor="start">
                {((100 * n) / rows.length).toFixed(1)}%
              </text>
              {prev !== undefined && (
                <text x={791} y={y + 31} className="svg-muted">
                  减少 {prev - n} 次
                </text>
              )}
              {i < 3 && <Arrow d={`M431 ${y + 55} v17`} />}
            </Hit>
          )
        })}
      </Plot>
      <div className="row spread wrap block-title">
        <h3>
          {data.name} · {excluded ? '没有进入下一层' : '本层全部'} <span className="count">{list.length}</span>
        </h3>
        {next && (
          <label className="row">
            <input type="checkbox" checked={lost} onChange={(e) => setLost(e.target.checked)} />
            仅显示未进入下一层
          </label>
        )}
      </div>
      <EvidenceRows rows={list} />
    </>
  )
}
/** 标签是实际录入的关系。选中一个标签或场景后只突出直接相连的边。 */
function Relations() {
  const { review: r, cursor: c, select } = useReport()
  const [tag, setTag] = useState('')
  const tags = [...new Set(r.scenes.flatMap((s) => s.tags))]
  const h = Math.max(240, r.scenes.length * 53, tags.length * 48) + 40
  /** 按当前列的节点个数分配纵向位置，避免首尾贴边。 */
  const y = (i: number, n: number) => 20 + ((h - 40) * (i + 0.5)) / n
  return (
    <>
      <div className="row spread wrap control-row">
        <strong>
          {r.scenes.length} 个场景 · {tags.length} 个标签
        </strong>
        <Select
          label="关系标签"
          options={[['', '按当前场景'], ...tags.map((t) => [t, t] as [string, string])]}
          value={tag}
          onChange={setTag}
        />
      </div>
      {tags.length ? (
        <Plot
          label="场景与标签关系"
          height={h}
          after="连线表示场景包含右侧的标签。选择任意一侧可查看与它直接关联的记录。"
        >
          {r.scenes.flatMap((s, i) =>
            s.tags.map((t) => {
              const active = tag ? t === tag : s.id === c.scene
              return (
                <Arrow
                  key={s.id + ':' + t}
                  head={false}
                  d={curve(342, y(i, r.scenes.length), 639, y(tags.indexOf(t), tags.length))}
                  color={active ? 'var(--teal-mark)' : 'var(--border)'}
                  width={active ? 2.5 : 1}
                />
              )
            }),
          )}
          {r.scenes.map((s, i) => (
            <Node
              key={s.id}
              title={s.label}
              x={19}
              w={323}
              h={38}
              y={y(i, r.scenes.length) - 19}
              active={tag ? s.tags.includes(tag) : c.scene === s.id}
              onPick={() => {
                setTag('')
                select({ scene: s.id }, true)
              }}
            />
          ))}
          {tags.map((t, i) => (
            <Node
              key={t}
              x={639}
              w={241}
              h={35}
              y={y(i, tags.length) - 17.5}
              title={t + ' · ' + r.scenes.filter((s) => s.tags.includes(t)).length}
              active={tag ? tag === t : !!r.scenes.find((s) => s.id === c.scene)?.tags.includes(t)}
              onPick={() => setTag(tag === t ? '' : t)}
            />
          ))}
        </Plot>
      ) : (
        <Empty label="这些场景尚未加标签" />
      )}
      {tag ? (
        <div className="row wrap block-title">
          {r.scenes
            .filter((s) => s.tags.includes(tag))
            .map((s) => (
              <Button
                key={s.id}
                kind="border"
                onClick={() => select({ scene: s.id, view: 'compare', mode: 'versions' })}
              >
                {s.label}
                <ArrowUpRight size={13} />
              </Button>
            ))}
        </div>
      ) : (
        <PointInfo />
      )}
    </>
  )
}
/** 输入流向版本，引出各自的输出与判定。没有执行记录的版本明确标空。 */
function DataFlow() {
  const { review: r, scene: s, frame: f, select } = useSelection()
  const h = r.versions.length * 106 + 50
  return (
    <>
      <ChartTools version={false} />
      <Plot
        label="输入与各版输出关系"
        height={h}
        min={645}
        after="左侧为同一份测试输入，右侧为各版实际返回或观察到的结果。"
      >
        <Node title={s.label} subtitle={plain(s.input)} x={16} y={h / 2 - 36} w={192} h={72} />
        {r.versions.map((v, i) => {
          const y = i * 106 + 72
          return (
            <g key={v.id}>
              <Arrow d={curve(208, h / 2, 264, y)} />
              <Node x={268} y={y - 30} title={v.label} subtitle={v.sha?.slice(0, 8)} w={145} />
              <Arrow d={curve(413, y, 452, y)} />
              <Node
                x={456}
                y={y - 30}
                w={236}
                title={display(f.values[v.id], f.unit)}
                subtitle={f.event || f.label}
                onPick={() => select({ view: 'B09', right: v.id })}
              />
              <Arrow d={curve(692, y, 732, y)} />
              <Node
                x={737}
                y={y - 30}
                w={144}
                title={checkLabels[check(f, v.id)]}
                state={tones[check(f, v.id)]}
                onPick={() => select({ view: 'C04', mode: 'expected', right: v.id })}
              />
            </g>
          )
        })}
      </Plot>
      {s.input !== undefined && (
        <div className="point-info">
          <DataValue value={s.input} />
        </div>
      )}
      <Timeline key={s.id} />
      <PointInfo />
    </>
  )
}
/** 证据血缘只读取已声明的源码引用，绝不将相似的文件名猜成关联。 */
function Lineage() {
  const { review: r, scene: s, frame: f, cursor: c, select } = useSelection()
  const id = f.source || s.source,
    source = r.sources.find((x) => x.id === id)
  const rows = points(r, c.left, c.right).filter((x) => (x.frame.source || x.scene.source) === id)
  const scenes = r.scenes.filter((scene) => rows.some((x) => x.scene === scene))
  const n = Math.max(1, scenes.length),
    h = n * 77 + 71
  return (
    <>
      <ChartTools />
      {source ? (
        <>
          <div className="row wrap spread map-toolbar">
            <code>
              {source.path} · L{source.start}
            </code>
            <Button compact kind="border" onClick={() => select({ source: source.id, view: 'C05' })}>
              <FileCode2 size={14} />
              查看源码
            </Button>
          </div>
          <Plot
            label="源码引用与采样记录"
            height={h}
            min={616}
            after="仅表示报告实际标注的来源关系，没有逐行执行覆盖信息。"
          >
            <Node
              x={15}
              y={h / 2 - 34}
              w={216}
              h={68}
              title={source.path.split('/').at(-1)!}
              subtitle={'L' + source.start + (source.end ? '–' + source.end : '')}
              onPick={() => select({ view: 'C05', source: source.id })}
            />
            {scenes.map((scene, i) => {
              const y = 67 + i * 77,
                items = rows.filter((x) => x.scene === scene)
              const item = items.find((x) => x.frame === f) ?? items[0]!,
                state = verdict(item.frame, c.left, c.right)
              /** 选中关联项时同步具体场景与采样位置。 */
              const action = () => select({ scene: scene.id, step: item.frame.index }, true)
              return (
                <g key={scene.id}>
                  <Arrow d={curve(231, h / 2, 300, y)} />
                  <Node
                    x={305}
                    y={y - 29}
                    w={272}
                    title={scene.label}
                    subtitle={items.length + ' 条引用'}
                    active={s === scene}
                    onPick={action}
                  />
                  <Arrow d={curve(577, y, 637, y)} />
                  <Node
                    x={642}
                    y={y - 29}
                    w={243}
                    title={item.frame.label}
                    subtitle={directional(r, c, state)}
                    state={state}
                    onPick={() =>
                      select({ scene: scene.id, step: item.frame.index, view: 'compare', mode: 'versions' })
                    }
                  />
                </g>
              )
            })}
          </Plot>
          {source.note && <p className="footnote">{shorten(source.note, 300)}</p>}
        </>
      ) : (
        <Empty label="这个时刻没有标注源码引用">
          <Button onClick={() => select({ view: 'C05' })}>查看所有源码说明</Button>
        </Empty>
      )}
      <Timeline key={s.id} />
      <PointInfo />
    </>
  )
}
/** 用当前报告的同一份场景集合生成不同的关系视图。 */
export function RelationsView() {
  const { cursor: c } = useReport()
  if (c.view === 'B02') return <Relations />
  if (c.view === 'B03') return <DataFlow />
  if (c.view === 'B04') return <Lineage />
  if (c.view === 'B05') return <Sankey />
  return <Funnel />
}
