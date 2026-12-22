import { ArrowRight, ArrowUpRight, ChevronRight, FileCode2, ListOrdered, ScanEye } from 'lucide-react'
import { imageOf } from '../core/normalize'
import type { CodeStructure, DataFlow, Review, Cursor } from '../core/types'
import { Button, cx, DataValue } from '../ui/atoms'
import { useReport } from '../ui/host'
import { Screenshot } from './result'

/** 导读和时序共用一个实测入口。两个时刻只取同一个版本，避免把操作前后误读成版本差异。 */
export function flowSample(r: Review, flow?: DataFlow) {
  const scene = r.scenes.find((s) => s.id === flow?.scene)
  const end = (flow?.step || 1) - 1
  const frame = scene?.frames[end]
  if (!scene || !frame) return
  const start = (flow?.compareFrom || 0) - 1
  const previous = scene.frames[start]
  const left = r.versions[0]!,
    right = r.versions[1]!
  const position: Partial<Cursor> = {
    view: 'compare',
    scene: scene.id,
    left: left.id,
    right: right.id,
    step: previous ? start : end,
    peer: end,
    mode: previous ? 'moments' : 'versions',
  }
  const pair = [
    { v: previous ? right : left, sample: previous || frame },
    { v: right, sample: frame },
  ]
  const photos = pair.every(({ v, sample }) => imageOf(r, sample.images?.[v.id]))
  return { frame, scene, position, pair, photos, previous }
}

/** 先读用户能看到的变化，再从选中的环节进入对应源码和完整时序。 */
export function Guide({
  data,
  flow,
  current,
  chooseEdge,
  chooseNode,
  showSequence,
}: {
  data: CodeStructure
  flow: DataFlow
  current: number
  chooseEdge: (hop: number) => void
  chooseNode: (id: string) => void
  showSequence: (hop: number) => void
}) {
  const { review: r, select } = useReport()
  const stages = flow.stages?.length
    ? flow.stages
    : flow.steps.map((s, i) => ({
        label: data.nodes.find((n) => n.id === s.to)?.caption || '第 ' + (i + 1) + ' 步',
        value: s.label,
        hop: i + 1,
      }))
  const exact = stages.find((s) => s.hop === current)
  const stage = exact || stages.find((s) => s.hop >= current) || stages.at(-1)!
  const action = flow.steps[stage.hop - 1]!
  const src = r.sources.find((s) => s.id === action.source)
  const at = src?.focus?.[0] || src?.start
  const actors = [...new Set([action.from, action.to])].map((id) => data.nodes.find((n) => n.id === id)!)
  const outcome = flowSample(r, flow)
  return (
    <div className="guide">
      {flow.summary && <p className="guide-answer">{flow.summary}</p>}
      <div className="guide-path" aria-label="关键过程">
        {stages.map((item, i) => {
          const step = flow.steps[item.hop - 1]!
          return (
            <div className="guide-tile" key={i}>
              {i > 0 && <ArrowRight className="guide-arrow" size={18} />}
              <button
                className={cx('guide-step', !!step.issue && 'issue')}
                aria-pressed={item === stage}
                onClick={() => chooseEdge(item.hop)}
              >
                <span>
                  <i>{i + 1}</i>
                  {item.label}
                </span>
                <b>{item.value || step.label}</b>
              </button>
            </div>
          )
        })}
      </div>
      <div className={cx('guide-lower', !outcome && 'solo')}>
        <section className="guide-reason" aria-label="这一步的解释">
          <div className="row spread">
            <b>{stage.label}</b>
            <span className="subtle">第 {stages.indexOf(stage) + 1} 步</span>
          </div>
          {action.before && (
            <p className="guide-old">
              <span>改动前</span>
              {action.before}
            </p>
          )}
          <p>{action.detail || action.note || action.label}</p>
          <div className="guide-actors">
            {actors.map((n, i) => (
              <div key={n.id}>
                {i > 0 && <ArrowRight size={15} />}
                <button title={'在类图查看 ' + n.name} onClick={() => chooseNode(n.id)}>
                  <strong>
                    {n.caption || n.kind}
                    <ChevronRight size={13} />
                  </strong>
                  <code>{n.name}</code>
                </button>
              </div>
            ))}
          </div>
          <div className="row wrap">
            {src && (
              <Button
                compact
                kind="border"
                title={src.path}
                onClick={() =>
                  select({
                    view: 'C05',
                    source: src.id,
                    file: src.path,
                    line: at,
                    side: src.version === r.versions[0]!.id ? 'left' : 'right',
                  })
                }
              >
                <FileCode2 size={14} />
                {src.path.split('/').at(-1)} · L{at}
              </Button>
            )}
            <Button compact onClick={() => showSequence(stage.hop)}>
              <ListOrdered size={15} />
              看完整传递
            </Button>
          </div>
        </section>
        {outcome && (
          <section className="guide-result" aria-label="该场景的实测结果">
            <div className="row spread wrap">
              <b>
                <ScanEye size={16} /> {outcome.frame.label}
              </b>
              <Button compact onClick={() => select(outcome.position)}>
                查看实测 <ArrowUpRight size={14} />
              </Button>
            </div>
            <div className="guide-pair">
              {outcome.pair.map(({ v, sample }, i) => {
                const label =
                  (outcome.photos && sample.regions?.[v.id]?.[0]?.label) || (outcome.previous ? sample.label : '')
                return (
                  <div key={i}>
                    <span>
                      {v.label}
                      {label ? ' · ' + label : ''}
                    </span>
                    {outcome.photos ? (
                      <Screenshot review={r} frame={sample} version={v} />
                    ) : (
                      <div className="guide-value">
                        <DataValue value={sample.values[v.id]} />
                        {typeof sample.values[v.id] === 'number' && sample.unit}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
