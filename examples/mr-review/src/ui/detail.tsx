import { useState } from 'react'
import {
  Boxes,
  ChevronDown,
  ClipboardList,
  Code2,
  Columns2,
  FileSearch,
  Grid2X2,
  MessageSquarePlus,
  Workflow,
  Star,
} from 'lucide-react'
import { byView } from '../core/catalog'
import type { Verdict } from '../core/types'
import { counts, dominant, isPrimary, needsAttention, points, verdicts } from '../core/engine'
import { diffStat } from '../core/diff'
import { Badge, Boundary, Button, IconButton, Outcome } from './atoms'
import { useReport } from './host'
import { ViewBody } from './body'
import { ReviewTags } from './library'
import { available, extraOf, viewPosition } from './options'
import { Favorite, ViewPicker, ViewSymbol } from './gallery'
/** 保持核心入口不变，复杂图表在「更多视图」里按现有数据取用。 */
export function Detail() {
  const { review: r, cursor: c, extensions, open, show, prefs } = useReport()
  const [picker, setPicker] = useState(false)
  const files = diffStat(r.patch).files
  const sampled = points(r)
  const priority = dominant(sampled)
  const totals = counts(sampled)
  const states = priority === 'regressed' && totals.open ? (['regressed', 'open'] as const) : [priority]
  /** 将整条提交的最重要结果直接定位到对应矩阵和第一项样本。 */
  function inspectSummary(state: Verdict) {
    const row = sampled.find((p) => p.verdict === state)!
    open(r, { view: 'C07', result: state, scene: row.scene.id, step: row.frame.index, mode: 'versions' })
  }
  const main = [
    ['compare', '行为对照', Columns2, r.scenes.length, ''],
    ['structure', '类图与数据流', Workflow, r.structure?.nodes.length, ''],
    ['findings', '发现', ClipboardList, r.findings?.length || 0, r.findings?.length],
    ['C07', '测试矩阵', Grid2X2, r.scenes.length, points(r).length],
    ['C02', '代码改动', Code2, files, files],
    ['evidence', '证据', FileSearch, 1, ''],
  ] as const
  const core = main.some((x) => x[0] === c.view)
  const info = byView.get(c.view)
  const custom = extraOf(r, extensions).find((v) => v.id === c.view)
  const usable = available(r, extensions)
  const quick = [...new Set([...prefs.stars, ...(r.views || [])])]
    .map((k) => usable.find((v) => v.id === k))
    .filter((v) => v && v.id !== c.view && !main.some((t) => t[0] === v!.id))
    .slice(0, 4)
  /** 打开另一种解释当前数据的方式，尽量保持所选取样不变。 */
  function go(id: string) {
    open(r, viewPosition(r, id, c))
  }
  return (
    <main className="detail page">
      <div className="detail-head">
        <div className="row wrap title-row">
          <h1>{r.title}</h1>
          {sampled.length && needsAttention(priority) ? (
            states.map((state) => (
              <button
                key={state}
                className="summary-badge"
                title="在原始对照矩阵中查看所有对应时刻"
                onClick={() => inspectSummary(state)}
              >
                <Badge state={state} label={totals[state] + ' 次' + verdicts[state].label + ' ↗'} />
              </button>
            ))
          ) : (
            <Outcome review={r} />
          )}
          <ReviewTags review={r} />
        </div>
        {r.summary && c.view !== 'structure' && <p className="summary">{r.summary}</p>}
      </div>
      <nav aria-label="报告视图" className="view-tabs">
        {main.map(([id, label, Icon, enabled, count]) =>
          enabled ? (
            <button
              key={id}
              data-structure={id === 'structure' || undefined}
              aria-current={c.view === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon size={16} />
              {label}
              {count ? <small>{count}</small> : null}
            </button>
          ) : null,
        )}
        <button aria-current={!core ? 'page' : undefined} className="more-views" onClick={() => setPicker(true)}>
          <Boxes size={16} />
          <span>更多视图</span>
          <ChevronDown size={13} />
        </button>
        <IconButton
          className="tab-note"
          label="给当前位置写批注"
          icon={MessageSquarePlus}
          onClick={() => show({ id: 'annotate', position: c })}
        />
      </nav>
      {!core && (info || custom) && (
        <div className="special-label">
          <div className="row wrap">
            {info && <ViewSymbol info={info} />}
            <h2>{info?.name || custom?.label}</h2>
            {info && (
              <>
                <code className="code-id">{info.id}</code>
                <Favorite id={info.id} />
              </>
            )}
          </div>
          {info && <span className="subtle">{info.question}</span>}
        </div>
      )}
      {!isPrimary(r, c) && !['findings', 'evidence', 'structure', 'C02', 'C05'].includes(c.view) && (
        <div className="row spread wrap direction-hint">
          <span>当前版本组合与原始 MR 不同，复核进度按原始方向记录。</span>
          <Button
            compact
            kind="border"
            onClick={() => open(r, { ...c, left: r.versions[0]!.id, right: r.versions[1]!.id })}
          >
            恢复原始对照
          </Button>
        </div>
      )}
      <section className="view-space" data-current-view={c.view}>
        <Boundary key={c.view} label={info?.name || '当前视图'}>
          <ViewBody />
        </Boundary>
      </section>
      {quick.length > 0 && (
        <div className="row wrap related">
          <span>相关视图</span>
          {quick.map(
            (info) =>
              info && (
                <Button compact kind="border" key={info.id} onClick={() => go(info.id)}>
                  {prefs.stars.includes(info.id) && <Star size={13} />}
                  {info.name}
                </Button>
              ),
          )}
        </div>
      )}
      {picker && <ViewPicker close={() => setPicker(false)} />}
    </main>
  )
}
