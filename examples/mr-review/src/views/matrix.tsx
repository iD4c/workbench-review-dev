import { useState } from 'react'
import { ArrowUpRight, ChevronRight, PanelTopOpen } from 'lucide-react'
import {
  check,
  checkLabels,
  counts,
  directional,
  shortState,
  cursorFor,
  display,
  needsAttention,
  points,
  verdict,
  verdictOrder,
  verdicts,
} from '../core/engine'
import { Button, Badge, Blank, cx, DataValue, Empty, Select } from '../ui/atoms'
import { useReport } from '../ui/host'
import { VersionSwitch } from './compare'
import { MiniPair } from './result'
import type { Frame, Scene, Verdict } from '../core/types'

/** 展示全部场景的真实取样时刻。空格表示本场景没有这一步。 */
export function Matrix({ heat = false }: { heat?: boolean }) {
  const { review: r, cursor: c, open, select } = useReport()
  const filter = c.result || 'all'
  /** 让总览徽标、矩阵按钮与浏览器后退指向同一类结果。 */
  function setFilter(k: 'all' | Verdict) {
    select({ result: k === 'all' ? undefined : k }, true)
  }
  const tags = Array.from(new Set(r.scenes.flatMap((s) => s.tags)))
  const tag = c.tag && tags.includes(c.tag) ? c.tag : ''
  /** 按场景分类浏览时，返回矩阵和分享链接均保留该分类。 */
  function setTag(value: string) {
    select({ tag: value || undefined, result: undefined }, true)
  }
  const scenes = r.scenes.filter((s) => !tag || s.tags.includes(tag))
  const max = Math.max(1, ...scenes.map((s) => s.frames.length))
  const rows = points(r, c.left, c.right).filter((x) => !tag || x.scene.tags.includes(tag))
  const totals = counts(rows)
  const enabled = filter !== 'all' && totals[filter] === 0 ? 'all' : filter
  const list = rows.filter((row) => (enabled === 'all' ? needsAttention(row.verdict) : row.verdict === enabled))
  const columns = heat ? r.versions : [c.left, c.right].map((id) => r.versions.find((v) => v.id === id)!)
  /** 从单元格进入同一条证据的完整对照。 */
  function focus(scene: Scene, f: Frame, right = c.right) {
    open(
      r,
      cursorFor(r, {
        scene: scene.id,
        step: f.index,
        mode: 'versions',
        left: right === c.left ? c.right : c.left,
        right,
        view: 'compare',
      }),
    )
  }
  return (
    <div className="matrix-view">
      <div className="row wrap spread control-row">
        <VersionSwitch />
        {tags.length > 0 && (
          <Select
            label="按场景标签筛选"
            options={[['', '全部场景标签'], ...tags.map((t) => [t, t] as [string, string])]}
            value={tag}
            onChange={setTag}
          />
        )}
      </div>
      <div className="row wrap chips" role="group" aria-label="按结果筛选">
        <button className={cx(enabled === 'all' && 'active')} onClick={() => setFilter('all')}>
          全部 <b>{rows.length}</b>
        </button>
        {verdictOrder.map((k) =>
          totals[k] > 0 ? (
            <button
              key={k}
              className={cx(enabled === k && 'active')}
              onClick={() => setFilter(enabled === k ? 'all' : k)}
            >
              <i className={'dot ' + verdicts[k].tone} />
              {directional(r, c, k)}
              <b>{totals[k]}</b>
            </button>
          ) : null,
        )}
      </div>
      <div className="table-shell">
        <table className="matrix">
          <thead>
            <tr>
              <th>场景 / 步骤</th>
              {Array.from({ length: max }, (_, i) => (
                <th key={i}>{i + 1}</th>
              ))}
              {columns.map((v) => (
                <th key={v.id}>{v.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scenes.map((s) => {
              return (
                <tr key={s.id}>
                  <th>
                    <button onClick={() => focus(s, s.frames[0]!)} title={s.label}>
                      {s.label}
                    </button>
                  </th>
                  {Array.from({ length: max }, (_, i) => {
                    const f = s.frames[i]
                    if (!f) return <td key={i} />
                    const status = verdict(f, c.left, c.right)
                    const hint = [
                      s.label,
                      f.label,
                      directional(r, c, status),
                      display(f.values[c.left], f.unit) + ' → ' + display(f.values[c.right], f.unit),
                    ].join(' · ')
                    return (
                      <td key={i}>
                        <button
                          onClick={() => focus(s, f)}
                          className={cx(
                            'matrix-cell',
                            verdicts[status].tone,
                            enabled !== 'all' && enabled !== status && 'dim',
                            s.id === c.scene && i === c.step && 'current',
                          )}
                          title={hint}
                          aria-label={hint}
                        >
                          {shortState(r, c, status)}
                        </button>
                      </td>
                    )
                  })}
                  {columns.map((v) => {
                    const pass = s.frames.filter((f) => check(f, v.id) === 'pass').length
                    const checked = s.frames.filter((f) => ['pass', 'fail'].includes(check(f, v.id))).length
                    const score = checked ? 1 - pass / checked : undefined
                    const jump = s.frames.find((f) => check(f, v.id) === 'fail') ?? s.frames[0]!
                    return (
                      <td key={v.id}>
                        <button
                          className="ratio"
                          title={v.label + ' · 符合预期 / 可判定'}
                          style={
                            heat && score !== undefined
                              ? {
                                  background:
                                    'color-mix(in srgb, var(--red) ' +
                                    Math.round(score * 55) +
                                    '%, var(--green-soft))',
                                }
                              : undefined
                          }
                          onClick={() => focus(s, jump, v.id)}
                        >
                          {checked ? (
                            <>
                              {pass}
                              <small> / {checked}</small>
                            </>
                          ) : (
                            <Blank />
                          )}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="footnote">
        每格为一次取样。右侧为符合预期数 / 可判定数，横杠表示没有可判定的记录。
        {heat ? '颜色越深，偏差比例越大。' : '点击格子核对两个版本。'}
      </p>
      <div className="row wrap spread block-title">
        <h3>
          {enabled === 'all' ? '值得复核的时刻' : directional(r, c, enabled)}
          <span className="count">{list.length}</span>
        </h3>
        <span className="subtle">相邻时刻可能属于同一问题。</span>
      </div>
      {list.length ? (
        <div className="table-shell">
          <table className="table">
            <thead>
              <tr>
                <th>场景</th>
                <th>步骤</th>
                <th>对照结果</th>
                <th>前后变化</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map(({ scene, frame, verdict: v }) => (
                <tr key={scene.id + ':' + frame.id}>
                  <td>{scene.label}</td>
                  <td>{frame.label}</td>
                  <td>
                    <Badge state={v} label={directional(r, c, v)} />
                  </td>
                  <td>
                    <MiniPair frame={frame} left={c.left} right={c.right} />
                  </td>
                  <td>
                    <Button compact onClick={() => focus(scene, frame)}>
                      对照 <ChevronRight size={13} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty label="当前范围内没有待复核时刻" icon={PanelTopOpen} />
      )}
    </div>
  )
}
/** 独立查看每一版的实际输出，不把未定义预期标为通过。 */
export function ValuesTable({ decision = false }: { decision?: boolean }) {
  const { review: r, cursor: c, open } = useReport()
  const [status, setStatus] = useState('all')
  const rows = points(r, c.left, c.right).filter((p) => status === 'all' || needsAttention(p.verdict))
  const columns = decision ? r.versions.filter((v) => v.id === c.right || v.id === c.left) : r.versions
  return (
    <section>
      <div className="row wrap spread control-row">
        <VersionSwitch />
        <Select
          label="结果范围"
          value={status}
          onChange={setStatus}
          options={[
            ['all', '全部时刻'],
            ['focus', '需要复核'],
          ]}
        />
      </div>
      <div className="table-shell">
        <table className="table values">
          <thead>
            <tr>
              <th>场景与步骤</th>
              {decision && <th>输入条件</th>}
              <th>预期</th>
              {columns.map((v) => (
                <th key={v.id}>{v.label}</th>
              ))}
              <th>比较</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ scene: s, frame: f, verdict: v }) => (
              <tr key={s.id + ':' + f.id}>
                <th>
                  <button
                    className="text-button"
                    onClick={() =>
                      open(r, {
                        view: 'compare',
                        left: c.left,
                        right: c.right,
                        mode: 'versions',
                        scene: s.id,
                        step: f.index,
                      })
                    }
                  >
                    {s.label} <ArrowUpRight size={12} />
                  </button>
                  <small>{f.label}</small>
                </th>
                {decision && (
                  <td>
                    <DataValue value={s.input} />
                  </td>
                )}
                <td>
                  {f.policy === 'observe' || f.expected === undefined ? (
                    <span className="subtle">仅观察</span>
                  ) : (
                    <DataValue value={f.expected} />
                  )}
                </td>
                {columns.map((ver) => (
                  <td key={ver.id} className={'value-cell ' + check(f, ver.id)}>
                    <DataValue value={f.values[ver.id]} />
                    <small>{checkLabels[check(f, ver.id)]}</small>
                  </td>
                ))}
                <td>
                  <Badge state={v} label={directional(r, c, v)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <Empty label="没有符合条件的记录" />}
    </section>
  )
}
