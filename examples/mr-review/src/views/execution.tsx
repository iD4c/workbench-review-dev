import { useState } from 'react'
import { ArrowRight, ChevronsRight, Search } from 'lucide-react'
import {
  check,
  checkLabels,
  directional,
  display,
  equal,
  needsAttention,
  plain,
  verdict,
  verdicts,
} from '../core/engine'
import type { CheckState, Frame, Verdict } from '../core/types'
import { Badge, Button, cx, DataValue, Empty, Select } from '../ui/atoms'
import { useSelection } from '../ui/host'
import { SceneInfo, Timeline } from './compare'
import { Panel } from './result'
import { Arrow, ChartTools, curve, Hit, Node, Plot, PointInfo, shorten } from './plot'

/** 从实测事件得到一条路径，在每个步骤给出判断分支，绝不把没执行过的步骤补齐。 */
function Flow() {
  const { review: r, scene: s, cursor: c, select } = useSelection()
  const rows = s.frames
  const total = rows.length
  const changed = rows.filter((f) => needsAttention(verdict(f, c.left, c.right)))
  return (
    <>
      <ChartTools />
      <Plot
        width={840}
        height={total * 79 + 92}
        label="事件步骤与检查分支"
        after="竖线按采集顺序连接。右侧为每次采样的判断，点击步骤查看原值。"
      >
        <text x={70} y={27} className="svg-muted">
          事件
        </text>
        <text x={337} y={27} textAnchor="middle" className="svg-muted">
          观测步骤
        </text>
        <text x={652} y={27} textAnchor="middle" className="svg-muted">
          判断结果
        </text>
        {rows.map((f, i) => {
          const v = verdict(f, c.left, c.right),
            k = verdicts[v],
            y = 45 + i * 79
          /** 将选中事件同步到当前回放步骤。 */
          const focus = () => select({ step: i }, true)
          const detail = display(f.values[c.right], f.unit)
          return (
            <g key={f.id}>
              {i > 0 && <Arrow d={`M337 ${y - 30} V${y - 3}`} />}
              <text x={25} y={y + 30} className="svg-muted">
                {String(i + 1).padStart(2, '0')}
              </text>
              <text x={57} y={y + 30} className="mono-svg">
                {shorten(f.event || '记录', 11)}
              </text>
              <Node x={207} y={y} w={260} h={50} title={f.label} active={c.step === i} onPick={focus} />
              <Arrow d={`M467 ${y + 25} H552`} color={'var(--' + k.tone + '-mark)'} dashed={!needsAttention(v)} />
              <Node
                x={557}
                y={y}
                w={244}
                h={50}
                title={directional(r, c, v)}
                subtitle={detail}
                state={v}
                onPick={focus}
              />
            </g>
          )
        })}
        <text x={338} y={total * 79 + 60} textAnchor="middle" className="svg-muted">
          {changed.length ? '有 ' + changed.length + ' 个时刻可进一步确认' : '没有待复核的时刻'}
        </text>
      </Plot>
      <PointInfo />
    </>
  )
}
/** 检查结论的有向依赖关系。缺少独立预期时，结果只依赖两份观测。 */
function Dependencies() {
  const { review: r, scene: s, frame: f, cursor: c, select } = useSelection()
  const pair = [c.left, c.right].map((id) => r.versions.find((v) => v.id === id)!)
  const expected = f.expected !== undefined && f.policy !== 'observe'
  const result = verdict(f, c.left, c.right)
  return (
    <>
      <ChartTools />
      <Plot
        height={345}
        label="结论依赖图"
        after="指向某个节点的线说明判断它需要哪些记录。点击原始结果可打开属性检查器。"
      >
        <Node
          x={14}
          y={141}
          w={146}
          title="场景输入"
          subtitle={s.input === undefined ? s.label : plain(s.input)}
        />
        {pair.map((v, i) => {
          const y = 36 + i * 214,
            cy = y + 30,
            state = check(f, v.id)
          const label = display(f.values[v.id], f.unit)
          return (
            <g key={v.id}>
              <Arrow d={curve(160, 171, 209, cy)} />
              <Node
                x={214}
                y={y}
                w={206}
                h={60}
                title={v.label}
                subtitle={label}
                onPick={() => select({ view: 'B09' })}
              />
              <Arrow d={curve(420, cy, 469, cy)} />
              {expected && <Arrow d={curve(420, 170, 469, cy)} dashed />}
              <Node x={474} y={y} w={155} h={60} title={checkLabels[state]} state={checkTone[state]} />
              <Arrow d={curve(629, cy, 704, 171)} />
            </g>
          )
        })}
        <Node
          x={214}
          y={141}
          w={206}
          title={expected ? '独立预期' : '未给出预期'}
          subtitle={expected ? display(f.expected, f.unit) : '仅比较观测差异'}
          onPick={() => select({ view: 'C04' })}
        />
        <Node
          x={709}
          y={141}
          w={177}
          title={directional(r, c, result)}
          subtitle={f.label}
          state={result}
          onPick={() => select({ view: 'compare', mode: 'versions' })}
        />
      </Plot>
      <Timeline key={s.id} />
      <PointInfo />
    </>
  )
}
const checkTone: Record<CheckState, Verdict> = {
  pass: 'same',
  fail: 'regressed',
  observe: 'observe',
  unknown: 'missing',
}
/** 按实际事件的角色对齐，时序图突出收发方向，泳道图把操作放回发起者列。 */
function Messages({ lanes = false }: { lanes?: boolean }) {
  const { review: r, scene: s, cursor: c, select } = useSelection()
  const [actor, setActor] = useState('')
  const events = s.frames.filter((f) => !!f.actor && !!f.target)
  const roles = [...new Set(events.flatMap((f) => [f.actor!, f.target!]))]
  const w = Math.max(780, roles.length * 144 + 92),
    column = (w - 66) / Math.max(1, roles.length)
  const gap = lanes ? 91 : 68,
    height = gap * events.length + 86
  const filter = roles.includes(actor) ? actor : ''
  /** 将参与者映射到各列中心，给左侧编号留出空间。 */
  const x = (name: string) => 61 + column * (roles.indexOf(name) + 0.5)
  return (
    <>
      <ChartTools version={false}>
        <Select
          value={filter}
          label="高亮参与方"
          onChange={setActor}
          options={[['', '所有参与方'], ...roles.map((r) => [r, r] as [string, string])]}
        />
      </ChartTools>
      {events.length ? (
        <Plot
          width={w}
          height={height}
          min={Math.min(850, w)}
          label={lanes ? '角色泳道' : '事件时序'}
          after="角色来自采样记录的事件标注，纵向表示先后，间距不代表耗时。"
        >
          {roles.map((name, i) => (
            <g key={name}>
              {lanes ? (
                <rect
                  x={x(name) - column / 2 + 1}
                  y={51}
                  width={column - 2}
                  height={height - 65}
                  fill={i % 2 ? 'var(--surface2)' : 'var(--bg)'}
                  rx={7}
                />
              ) : (
                <line
                  x1={x(name)}
                  x2={x(name)}
                  y1={53}
                  y2={height - 19}
                  stroke="var(--muted-mark)"
                  strokeDasharray="5 4"
                />
              )}
              <Node
                title={name}
                x={x(name) - column * 0.41}
                y={13}
                w={column * 0.82}
                h={33}
                active={filter === name}
                onPick={() => setActor(name === filter ? '' : name)}
              />
            </g>
          ))}
          {events.map((f, i) => {
            const a = x(f.actor!),
              b = x(f.target!),
              y = 84 + i * gap
            const v = verdict(f, c.left, c.right),
              tone = verdicts[v].tone
            const selected = f.index === c.step
            /** 从这条消息跳到对应步骤，避免每次点击都新增浏览历史。 */
            const go = () => select({ step: f.index }, true)
            const visible = !filter || f.actor === filter || f.target === filter
            return (
              <Hit
                key={f.id}
                title={[f.actor + ' → ' + f.target, f.label, f.event, directional(r, c, v)].join(' · ')}
                onPick={go}
                className={tone}
                style={{ opacity: visible ? 1 : 0.22 }}
              >
                <rect
                  x={9}
                  y={y - 26}
                  width={w - 18}
                  height={gap - 5}
                  rx={8}
                  fill={selected ? 'var(--accent-soft)' : 'transparent'}
                  opacity={0.7}
                />
                <text x={24} y={y + 7} className="svg-muted">
                  {String(f.index + 1).padStart(2, '0')}
                </text>
                {lanes ? (
                  <>
                    <rect
                      x={a - column * 0.45}
                      y={y - 18}
                      width={column * 0.9}
                      height={46}
                      rx={7}
                      fill="var(--wash)"
                      stroke="var(--ink)"
                    />
                    <text x={a} y={y + 2} textAnchor="middle" style={{ fontWeight: 600, fill: 'var(--tone)' }}>
                      {shorten(f.label, column / 16)}
                    </text>
                    <text x={a} y={y + 18} textAnchor="middle" className="svg-muted">
                      {shorten(f.event || '', column / 14)}
                    </text>
                    <Arrow
                      d={a !== b ? `M${a} ${y + 28} V${y + 43} H${b} V${y + 21}` : `M${a} ${y + 28} v12 h30 v-10`}
                      color="var(--ink)"
                    />
                    {a !== b && (
                      <text x={b} y={y + 13} textAnchor="middle">
                        {f.target}接收
                      </text>
                    )}
                  </>
                ) : (
                  <>
                    <Arrow
                      d={a === b ? `M${a} ${y} h44 v16 h-44` : `M${a} ${y + 4} H${b}`}
                      color="var(--tone)"
                      width={selected ? 2.6 : 1.6}
                    />
                    <circle cx={a} cy={a === b ? y : y + 4} r={4} fill="var(--tone)" />
                    <text
                      x={(a + b) / 2}
                      y={y - 6}
                      textAnchor="middle"
                      style={{ fontWeight: selected ? 650 : 500 }}
                    >
                      {shorten(f.label, Math.max(8, Math.abs(b - a) / 14))}
                    </text>
                    <text x={(a + b) / 2} y={y + 24} textAnchor="middle" className="svg-muted">
                      {shorten(f.event || '', Math.max(10, Math.abs(b - a) / 12))}
                    </text>
                  </>
                )}
              </Hit>
            )
          })}
        </Plot>
      ) : (
        <Empty label="此场景没有记录事件角色" />
      )}
      <PointInfo />
    </>
  )
}
/** 为每一时刻给出具体结果，支持定位第一次分歧。 */
function EventAxis() {
  const { scene: s, cursor: c, select, review: r } = useSelection()
  const [changes, setChanges] = useState(false)
  const data = s.frames.map((f) => ({ f, state: verdict(f, c.left, c.right) }))
  const first = data.find(({ f }) => !equal(f.values[c.left], f.values[c.right]))
  const cols = [c.left, c.right].map((id) => r.versions.find((v) => v.id === id)!)
  return (
    <>
      <ChartTools />
      <div className="row wrap spread axis-tools">
        <label className="row">
          <input type="checkbox" checked={changes} onChange={(e) => setChanges(e.target.checked)} />
          只看结果变化
        </label>
        {first && (
          <Button kind="border" compact onClick={() => select({ step: first.f.index }, true)}>
            <Search size={14} />
            首个分歧 · 第 {first.f.index + 1} 步
          </Button>
        )}
      </div>
      <div className="event-axis">
        {data
          .filter(({ f }) => !changes || !equal(f.values[c.left], f.values[c.right]))
          .map(({ f, state: v }) => (
            <button
              key={f.id}
              className={cx('axis-item', verdicts[v].tone, c.step === f.index && 'selected')}
              onClick={() => select({ step: f.index }, true)}
            >
              <i>{f.index + 1}</i>
              <span>
                <strong>{f.label}</strong>
                <code>{f.event}</code>
              </span>
              <div>
                {cols.map((ver) => (
                  <div key={ver.id}>
                    <small>{ver.label}</small>
                    <span>{display(f.values[ver.id], f.unit)}</span>
                  </div>
                ))}
              </div>
              <Badge state={v} label={directional(r, c, v)} />
            </button>
          ))}
      </div>
      <PointInfo />
    </>
  )
}
/** 聚合同一版本中实测出现的判定转移。节点只代表判定状态，不外推业务事件规则。 */
function States() {
  const { review: r, cursor: c, select, scene: s } = useSelection()
  const [scope, setScope] = useState('all')
  const edges = new Map<string, { from: CheckState; to: CheckState; events: { scene: string; f: Frame }[] }>()
  const nodes = new Map<CheckState, number>()
  for (const scene of scope === 'all' ? r.scenes : [s])
    for (const f of scene.frames) {
      const to = check(f, c.right)
      nodes.set(to, (nodes.get(to) || 0) + 1)
      if (!f.index) continue
      const from = check(scene.frames[f.index - 1]!, c.right)
      const id = from + '-' + to
      const entry = edges.get(id) ?? { from, to, events: [] }
      entry.events.push({ scene: scene.id, f })
      edges.set(id, entry)
    }
  const keys = [...nodes.keys()],
    pairs = [...edges.entries()]
  const [chosen, setChosen] = useState('')
  const pair = edges.get(chosen) || pairs.find(([, e]) => e.from !== e.to)?.[1] || pairs[0]?.[1]
  /** 将状态沿椭圆排列，只有一个状态时水平居中。 */
  const position = (v: CheckState) => ({
    x: 440 + Math.cos((keys.indexOf(v) * 2 * Math.PI) / keys.length) * Math.min(235, keys.length > 1 ? 235 : 0),
    y: 200 + Math.sin((keys.indexOf(v) * 2 * Math.PI) / keys.length) * 119,
  })
  return (
    <>
      <ChartTools version={false} scene={scope !== 'all'}>
        <Select
          label="统计范围"
          value={scope}
          onChange={setScope}
          options={[
            ['all', '全部场景'],
            ['scene', '单一场景'],
          ]}
        />
        <Select
          label="观察版本"
          value={c.right}
          onChange={(right) => select({ right })}
          options={r.versions.map((v) => [v.id, v.label])}
        />
      </ChartTools>
      <Plot
        width={880}
        height={407}
        label="相邻时刻实测判定转移"
        after="每条箭头汇总一个场景内相邻两步的判定变化。图中没有出现的路径并不代表系统禁止这条路径。"
      >
        {pairs.map(([id, e]) => {
          const a = position(e.from),
            b = position(e.to),
            same = e.from === e.to
          const active = pair === e
          const dx = b.x - a.x,
            dy = b.y - a.y,
            length = Math.hypot(dx, dy) || 1
          const px = dx / length,
            py = dy / length
          const dist = 1 / Math.max(Math.abs(px) / 77, Math.abs(py) / 31)
          const mx = (a.x + b.x) / 2 - py * 47,
            my = (a.y + b.y) / 2 + px * 47
          const out = a.x > 440 ? 1 : -1
          const path = same
            ? `M${a.x + out * 15} ${a.y - 30} c${out * 20} -71 ${out * 120} -53 ${out * 75} 25`
            : `M${a.x} ${a.y} Q${mx} ${my} ${b.x - px * dist - py * 16} ${b.y - py * dist + px * 16}`
          const tx = same ? a.x + out * 72 : mx + py * 18,
            ty = same ? a.y - 61 : my - px * 18
          return (
            <Hit
              key={id}
              title={checkLabels[e.from] + ' → ' + checkLabels[e.to] + ' · ' + e.events.length + ' 次'}
              onPick={() => setChosen(id)}
            >
              <path d={path} stroke="transparent" strokeWidth={14} fill="none" />
              <Arrow d={path} color={active ? 'var(--accent)' : 'var(--muted-mark)'} width={active ? 2.4 : 1.7} />
              <rect
                x={tx - 15}
                y={ty - 12}
                width={30}
                height={24}
                rx={7}
                fill={active ? 'var(--accent-soft)' : 'var(--surface2)'}
              />
              <text x={tx} y={ty + 5} textAnchor="middle">
                {e.events.length}
              </text>
            </Hit>
          )
        })}
        {keys.map((k) => (
          <Node
            key={k}
            x={position(k).x - 74}
            y={position(k).y - 29}
            w={148}
            title={checkLabels[k]}
            state={checkTone[k]}
            subtitle={nodes.get(k) + ' 次采样'}
          />
        ))}
      </Plot>
      {pair ? (
        <>
          <div className="row wrap block-title">
            <strong>{checkLabels[pair.from]}</strong>
            <ArrowRight size={14} />
            <strong>{checkLabels[pair.to]}</strong>
            <small>{pair.events.length} 次</small>
          </div>
          <div className="row wrap">
            {pair.events.map(({ scene, f }) => (
              <Button
                key={scene + ':' + f.id}
                compact
                kind="border"
                onClick={() =>
                  select({ view: 'compare', mode: 'moments', scene, step: f.index - 1, peer: f.index })
                }
              >
                {r.scenes.find((sc) => sc.id === scene)?.label} · {f.index + 1} <ChevronsRight size={13} />
              </Button>
            ))}
          </div>
        </>
      ) : (
        <Empty label="只有单条记录，无法比较相邻结果" />
      )}
    </>
  )
}
/** 固定一个版本逐步重放，旁边列出每次事件和最小输入。 */
function Replay() {
  const { review: r, scene: s, frame: f, cursor: c, select } = useSelection()
  const v = r.versions.find((v) => v.id === c.right)!
  return (
    <>
      <ChartTools version={false}>
        <Select
          label="回放版本"
          value={c.right}
          onChange={(right) => select({ right })}
          options={r.versions.map((v) => [v.id, v.label])}
        />
      </ChartTools>
      <div className="replay">
        <div className="replay-log">
          {s.frames.map((x) => (
            <button
              key={x.id}
              className={cx(x === f && 'selected')}
              onClick={() => select({ step: x.index }, true)}
            >
              <span>{x.index + 1}</span>
              <div>
                <b>{x.label}</b>
                <code>{x.event}</code>
              </div>
            </button>
          ))}
        </div>
        <div className="replay-main">
          <Panel review={r} scene={s} frame={f} version={v} marked />
          {f.detail?.[c.right] !== undefined && (
            <details>
              <summary>本步字段</summary>
              <DataValue value={f.detail[c.right]} />
            </details>
          )}
        </div>
      </div>
      <Timeline key={s.id} />
      <SceneInfo />
    </>
  )
}
/** 将适用的流程视图绑定到当前记录。 */
export function Execution() {
  const { cursor: c } = useSelection()
  switch (c.view) {
    case 'A01':
      return <Flow />
    case 'A02':
      return <Dependencies />
    case 'A04':
      return <Messages />
    case 'A05':
      return <Messages lanes />
    case 'A06':
      return <EventAxis />
    case 'A09':
      return <States />
    default:
      return <Replay />
  }
}
