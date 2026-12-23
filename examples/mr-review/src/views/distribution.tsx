import { useState } from 'react'
import { ArrowRight, Check, ChevronRight, MessageSquarePlus, SquareCheckBig } from 'lucide-react'
import {
  check,
  counts,
  directional,
  shortState,
  isPrimary,
  needsAttention,
  pointKey,
  points,
  verdictOrder,
} from '../core/engine'
import type { Point, Scene, Verdict } from '../core/types'
import { Badge, Bar, Button, cx, Empty, IconButton, Segmented, Select } from '../ui/atoms'
import { useReport } from '../ui/host'
import { VersionSwitch } from './compare'
import { MiniPair } from './result'
import { PointInfo } from './plot'

/** 每一行显示实测对照，选中后保留两列版本与原始时刻。 */
export function EvidenceRows({ rows, queue = false }: { rows: Point[]; queue?: boolean }) {
  const { review: r, cursor: c, select, show, prefs, setPrefs } = useReport()
  const [scope, setScope] = useState<'todo' | 'done' | 'all'>('todo')
  const items = rows.map((p) => {
    const position = {
      ...c,
      scene: p.scene.id,
      step: p.frame.index,
      mode: 'versions' as const,
      view: 'compare',
      file: undefined,
      source: undefined,
      line: undefined,
      side: undefined,
    }
    const key = pointKey(position)
    return { ...p, key, position, done: prefs.checked.includes(key) }
  })
  const visible = queue
    ? items.filter((x) => scope === 'all' || (x.done ? scope === 'done' : scope === 'todo'))
    : items
  return (
    <>
      {queue && (
        <div className="row spread wrap queue-tools">
          <Segmented
            label="复核状态"
            current={scope}
            select={setScope}
            options={[
              ['todo', '未看'],
              ['done', '已看'],
              ['all', '全部'],
            ]}
          />
          <span className="subtle">{visible.length} 个时刻 · 已看按场景和步骤同步</span>
        </div>
      )}
      {!visible.length ? (
        <Empty label="当前范围没有对应的采样">
          {queue && <Button onClick={() => setScope('all')}>查看全部</Button>}
        </Empty>
      ) : (
        <div className="queue detail-queue">
          {visible.map(({ scene: s, frame: f, verdict: v, key, done, position }) => (
            <div key={key} className={cx('queue-row', queue && done && 'seen', !queue && 'plain-row')}>
              {queue && (
                <button
                  className="tick"
                  title={done ? '标为未看' : '标为已看'}
                  aria-label={(done ? '标为未看' : '标为已看') + ' ' + s.label + ' ' + f.label}
                  aria-pressed={done}
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      checked: done ? p.checked.filter((k) => k !== key) : [...p.checked, key],
                    }))
                  }
                >
                  {done && <Check size={13} />}
                </button>
              )}
              <div>
                <div className="row wrap">
                  <Badge state={v} label={directional(r, c, v)} />
                  <small>第 {f.index + 1} 步</small>
                </div>
                <button className="row-title" onClick={() => select(position)}>
                  {s.label} <small>· {f.label}</small>
                </button>
              </div>
              <MiniPair frame={f} left={c.left} right={c.right} />
              <div className="row">
                {queue && (
                  <IconButton
                    label={'批注 ' + f.label}
                    icon={MessageSquarePlus}
                    onClick={() => show({ id: 'annotate', position })}
                  />
                )}
                <Button kind="border" onClick={() => select(position)}>
                  查看 <ChevronRight size={13} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
/** 横向比较不同版本。颜色强度只取决于有明确预期的实测偏差占比。 */
export function Heatmap() {
  const { review: r, cursor: c } = useReport()
  const [axis, setAxis] = useState<'scene' | 'tag'>('scene')
  const [choice, choose] = useState<{ group: string; id: string }>()
  const rows = points(r, c.left, c.right)
  const names = [...new Set(r.scenes.flatMap((s) => s.tags))]
  const groups =
    axis === 'tag'
      ? names.map((tag) => ({ name: tag, key: tag, items: rows.filter((p) => p.scene.tags.includes(tag)) }))
      : r.scenes.map((s) => ({ name: s.label, key: s.id, items: rows.filter((p) => p.scene.id === s.id) }))
  const cells = groups.map((g) => ({
    ...g,
    cols: r.versions.map((v) => {
      const failures = g.items.filter((p) => check(p.frame, v.id) === 'fail')
      const n = g.items.filter((p) => ['pass', 'fail'].includes(check(p.frame, v.id))).length
      return { id: v.id, name: v.label, failures, n, ratio: n ? failures.length / n : undefined }
    }),
  }))
  const current = cells.find((g) => choice?.group === g.key)
  const col = current?.cols.find((v) => v.id === choice?.id)
  return (
    <>
      <div className="row wrap spread control-row">
        {names.length ? (
          <Segmented
            label="热力图分组"
            current={axis}
            select={(a) => {
              setAxis(a)
              choose(undefined)
            }}
            options={[
              ['scene', '按场景'],
              ['tag', '按标签'],
            ]}
          />
        ) : (
          <span>按场景</span>
        )}
        <div className="row heat-scale">
          0% <i /> 100%　偏差占比
        </div>
      </div>
      <div className="table-shell">
        <table className="heatmap matrix">
          <thead>
            <tr>
              <th>{axis === 'scene' ? '场景' : '标签'}</th>
              {r.versions.map((v) => (
                <th key={v.id}>{v.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((g) => (
              <tr key={g.key}>
                <th>{g.name}</th>
                {g.cols.map((v) => {
                  const ratio = v.ratio,
                    active = col === v
                  const swatch =
                    ratio === undefined
                      ? 'var(--surface2)'
                      : ratio === 0
                        ? 'var(--green-soft)'
                        : 'color-mix(in srgb,var(--red-mark) ' + Math.round(18 + ratio * 72) + '%,var(--surface))'
                  return (
                    <td key={v.id}>
                      <button
                        aria-pressed={active}
                        style={{ background: swatch, color: ratio && ratio > 0.43 ? '#191716' : 'var(--text)' }}
                        onClick={() => choose(active ? undefined : { group: g.key, id: v.id })}
                        title={
                          g.name +
                          ' · ' +
                          v.name +
                          ' · ' +
                          (ratio === undefined
                            ? '无独立预期'
                            : v.failures.length + ' 个偏差 / ' + v.n + ' 个可判定时刻')
                        }
                      >
                        {ratio === undefined ? (
                          '—'
                        ) : (
                          <>
                            <b>{Math.round(100 * ratio)}%</b>
                            <span>
                              {v.failures.length} / {v.n}
                            </span>
                          </>
                        )}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="footnote">
        每格是偏差次数 / 可判定次数。横杠表示缺少可判定的记录。
        {axis === 'tag' ? '一个场景可能归入多个标签，请勿跨行相加。' : '点击格子展开时刻。'}
      </p>
      {current && col && (
        <div className="heat-details">
          <div className="row wrap block-title">
            <h3>
              {current.name} · {col.name}
            </h3>
            <span className="subtle">{col.failures.length ? '该版本偏离预期的步骤' : '该行所有步骤'}</span>
          </div>
          <HeatRows rows={col.failures.length ? col.failures : current.items} version={col.id} />
        </div>
      )}
    </>
  )
}
/** 热力图单元格落到选中版本，下一跳始终对齐该列与独立预期。 */
function HeatRows({ rows, version }: { rows: Point[]; version: string }) {
  const { select } = useReport()
  return (
    <div className="row wrap">
      {rows.map((p) => (
        <Button
          kind="border"
          key={p.scene.id + ':' + p.frame.id}
          onClick={() =>
            select({ view: 'C04', mode: 'expected', scene: p.scene.id, step: p.frame.index, right: version })
          }
        >
          {p.scene.label} · {p.frame.label}
          <ArrowRight size={13} />
        </Button>
      ))}
    </div>
  )
}
/** 不足分母的场景单独放在末尾，同时保留具体偏差次数。 */
function Ranking() {
  const { review: r, cursor: c, select } = useReport()
  const [order, setOrder] = useState('n')
  const data = r.scenes
    .map((s) => {
      const checked = s.frames.filter((f) => ['pass', 'fail'].includes(check(f, c.right)))
      const errors = checked.filter((f) => check(f, c.right) === 'fail')
      const old = s.frames.filter((f) => check(f, c.left) === 'fail').length
      return {
        s,
        den: checked.length,
        n: errors.length,
        ratio: checked.length ? errors.length / checked.length : -1,
        old,
        step: errors[0]?.index || 0,
      }
    })
    .sort(
      (a, b) =>
        Number(!!b.den) - Number(!!a.den) || (order === 'ratio' ? b.ratio - a.ratio : b.n - a.n) || b.den - a.den,
    )
  const target = r.versions.find((x) => x.id === c.right)!
  return (
    <>
      <div className="row spread wrap control-row">
        <VersionSwitch />
        <Select
          label="排序依据"
          value={order}
          onChange={setOrder}
          options={[
            ['n', '按偏差次数'],
            ['ratio', '按偏差占比'],
          ]}
        />
      </div>
      <div className="rank-list">
        {data.map(({ s, den, n, ratio, old, step }, i) => (
          <button
            key={s.id}
            className={cx(s.id === c.scene && 'selected')}
            onClick={() => select({ scene: s.id, step }, true)}
          >
            <small>{i + 1}</small>
            <span>{s.label}</span>
            <span className="rank-bar">
              <i style={{ width: (den ? ratio * 100 : 0) + '%' }} />
            </span>
            <b>{den ? n + ' / ' + den : '—'}</b>
            <small>{den ? Math.round(ratio * 100) + '%' : '仅观察'}</small>
            <small>基线 {old} 次</small>
          </button>
        ))}
      </div>
      <p className="footnote">
        条形表示{target.label}的偏差占比。相邻采样可能对应同一个问题，记录数量取决于场景长度。
      </p>
      <PointInfo />
    </>
  )
}
/** 本条 MR 的待复核时刻，自动排除已经核对成功的结果。 */
function Attention() {
  const { review: r, cursor: c, select } = useReport()
  const [status, setStatus] = useState('all')
  const all = points(r, c.left, c.right).filter((x) => needsAttention(x.verdict))
  const rows = all.filter((x) => status === 'all' || x.verdict === status)
  const order = rows.sort((a, b) => verdictOrder.indexOf(a.verdict) - verdictOrder.indexOf(b.verdict))
  return (
    <>
      <div className="row spread wrap control-row">
        <VersionSwitch />
        <Select
          label="复核类型"
          value={status}
          onChange={setStatus}
          options={[
            ['all', '全部待复核'],
            ...verdictOrder.filter(needsAttention).map((k) => [k, directional(r, c, k)] as [string, string]),
          ]}
        />
      </div>
      {all.length ? (
        <EvidenceRows rows={order} queue={isPrimary(r, c)} />
      ) : (
        <Empty label="这两列未发现需要复核的差异" icon={SquareCheckBig}>
          <Button kind="border" onClick={() => select({ view: 'C07' })}>
            查看完整矩阵
          </Button>
        </Empty>
      )}
    </>
  )
}
/** 按实际出现过的结果组合归组，不引入难以解释的相似度阈值。 */
function Clusters() {
  const { review: r, cursor: c, select } = useReport()
  const [kind, setKind] = useState<'set' | 'sequence'>('set')
  const rows = points(r, c.left, c.right)
  const map = new Map<string, { states: Verdict[]; scenes: Scene[]; members: Point[] }>()
  for (const scene of r.scenes) {
    const members = rows.filter((p) => p.scene === scene)
    const states =
      kind === 'set'
        ? verdictOrder.filter((v) => members.some((p) => p.verdict === v))
        : members.map((p) => p.verdict)
    const signature = states.join('/')
    const g = map.get(signature) ?? { states, scenes: [], members: [] }
    g.scenes.push(scene)
    g.members.push(...members)
    map.set(signature, g)
  }
  return (
    <>
      <div className="control-row row wrap spread">
        <VersionSwitch />
        <Segmented
          label="归组方法"
          current={kind}
          select={setKind}
          options={[
            ['set', '相同结果组合'],
            ['sequence', '相同顺序和次数'],
          ]}
        />
      </div>
      <div className="clusters">
        {[...map.values()]
          .sort((a, b) => b.scenes.length - a.scenes.length)
          .map((g) => (
            <article className="cluster" key={g.states.join('/')}>
              <div className="row wrap">
                {g.states.map((v, i) => (
                  <Badge
                    key={i}
                    state={v}
                    label={kind === 'sequence' ? shortState(r, c, v) : directional(r, c, v)}
                  />
                ))}
              </div>
              <div className="row spread">
                <span>{g.scenes.length} 个场景</span>
                <small>{g.members.length} 次采样</small>
              </div>
              <Bar data={counts(g.members)} />
              <div className="cluster-members">
                {g.scenes.map((s) => (
                  <button key={s.id} onClick={() => select({ scene: s.id, view: 'compare', mode: 'versions' })}>
                    {s.label} <ChevronRight size={14} />
                  </button>
                ))}
              </div>
            </article>
          ))}
      </div>
      <p className="footnote">
        {kind === 'sequence'
          ? '每一步的判断和先后顺序相同才归在一起。'
          : '只比较出现过哪些判断，不区分次数与顺序。'}
        同组不说明原因相同。
      </p>
    </>
  )
}
/** 分类判定图都从同一个原始时刻集合衍生。 */
export function Distribution() {
  const { cursor: c } = useReport()
  if (c.view === 'D05') return <Heatmap />
  if (c.view === 'D06') return <Ranking />
  if (c.view === 'D07') return <Attention />
  return <Clusters />
}
