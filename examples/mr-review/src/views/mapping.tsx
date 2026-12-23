import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, Focus, Maximize2 } from 'lucide-react'
import { check, equal, plain, verdicts } from '../core/engine'
import type { Value, Verdict } from '../core/types'
import { imageOf } from '../core/normalize'
import { Button, CheckBadge, cx, Empty, Select } from '../ui/atoms'
import { useReport, useSelection } from '../ui/host'
import { SceneInfo, Timeline } from './compare'
import { Result, Screenshot } from './result'
import { Arrow, ChartTools, curve, fmt, Node, Plot, PointInfo } from './plot'

/** 重复项按出现顺序配对。不同值不推断为重命名或同一实体。 */
export function pairLists(left: Value[], right: Value[]) {
  const used = new Set<number>()
  const matches = left.map((old) => {
    const i = right.findIndex((next, j) => !used.has(j) && equal(old, next))
    if (i !== -1) used.add(i)
    return i
  })
  return { matches, added: right.map((_, i) => i).filter((i) => !used.has(i)) }
}
/** 只在两侧都采集到有序值时绘制原始位置与新位置。 */
export function ListMap() {
  const { review: r, cursor: c, scene: s, frame: f, select } = useSelection()
  const [focus, setFocus] = useState(-1)
  const a = f.values[c.left],
    b = f.values[c.right]
  const rows = s.frames.filter((x) => Array.isArray(x.values[c.left]) && Array.isArray(x.values[c.right]))
  const l = r.versions.find((v) => v.id === c.left)!,
    v = r.versions.find((v) => v.id === c.right)!
  if (!Array.isArray(a) || !Array.isArray(b))
    return (
      <>
        <ChartTools />
        <Empty label="这一步没有两列可配对的列表">
          {rows.map((x) => (
            <Button key={x.id} kind="border" onClick={() => select({ step: x.index })}>
              {x.label}
            </Button>
          ))}
          <Button onClick={() => select({ view: 'compare', mode: 'versions' })}>查看两版原值</Button>
        </Empty>
      </>
    )
  const { matches, added } = pairLists(a, b)
  const missing = matches.filter((i) => i < 0).length
  const moved = matches.filter((j, i) => j >= 0 && j !== i).length
  /** 为列表的每行计算连线中心，两侧共用相同行距。 */
  const y = (i: number) => 52 + i * 63
  const selected = focus >= 0 && focus < a.length ? focus : matches.findIndex((n, i) => n >= 0 && i !== n)
  return (
    <>
      <ChartTools />
      <div className="map-toolbar row wrap spread">
        <div className="row wrap">
          <span>
            位置变化 <b>{moved}</b>
          </span>
          <span className="added">
            新增 <b>{added.length}</b>
          </span>
          <span className="removed">
            消失 <b>{missing}</b>
          </span>
        </div>
        <Select
          label="列表采样时刻"
          value={String(f.index)}
          options={rows.map((x) => [String(x.index), x.label])}
          onChange={(x) => {
            setFocus(-1)
            select({ step: +x })
          }}
        />
      </div>
      <Plot
        label="元素位置对应"
        height={Math.max(a.length, b.length, 1) * 63 + 69}
        min={620}
        after="按完整值一一配对，重复项按出现顺序对齐。改写或拆分后的文本可能同时出现在新增和消失中。"
      >
        <text x={24} y={30}>
          {l.label}
        </text>
        <text x={551} y={30}>
          {v.label}
        </text>
        {matches.map((j, i) =>
          j >= 0 ? (
            <Arrow
              key={i}
              d={curve(351, y(i) + 23, 546, y(j) + 23)}
              color={i === selected ? 'var(--accent)' : j === i ? 'var(--muted-mark)' : 'var(--violet-mark)'}
              width={i === selected ? 3 : 1.7}
            />
          ) : null,
        )}
        {a.map((val, i) => (
          <Node
            key={'a' + i}
            x={19}
            w={332}
            y={y(i)}
            h={46}
            title={i + 1 + '　' + plain(val)}
            active={i === selected}
            state={matches[i] === -1 ? 'regressed' : undefined}
            onPick={() => setFocus(i)}
          />
        ))}
        {b.map((val, i) => (
          <Node
            key={'b' + i}
            x={550}
            w={332}
            y={y(i)}
            h={46}
            title={i + 1 + '　' + plain(val)}
            state={added.includes(i) ? 'fixed' : undefined}
            active={selected >= 0 && matches[selected] === i}
            onPick={matches.includes(i) ? () => setFocus(matches.indexOf(i)) : undefined}
          />
        ))}
        {!a.length && !b.length && (
          <text x={450} y={73} textAnchor="middle">
            两个列表均为空
          </text>
        )}
      </Plot>
      {selected >= 0 && (
        <p className="footnote">
          {plain(a[selected])} ·{' '}
          {matches[selected] === -1
            ? '只在左列出现'
            : '第 ' + (selected + 1) + ' 位 → 第 ' + ((matches[selected] ?? -1) + 1) + ' 位'}
        </p>
      )}
      <PointInfo />
    </>
  )
}
/** 在同一个图片原点核对相对坐标，并列出能逐项对应的像素测量值。 */
export function Spatial() {
  const { review: r, cursor: c, frame: f, scene: s, select } = useSelection()
  const pair = [c.left, c.right].map((v) => r.versions.find((k) => k.id === v)!)
  const [marks, setMarks] = useState(true)
  const a = f.metrics?.[c.left],
    b = f.metrics?.[c.right]
  const labels = Array.from(new Set([...Object.keys(a || {}), ...Object.keys(b || {})]))
  const shots = s.frames.filter((x) => x.images?.[c.left] || x.images?.[c.right])
  return (
    <>
      <ChartTools />
      {shots.length ? (
        <>
          <div className="row spread wrap map-toolbar">
            <Select
              label="有截图的时刻"
              value={String(f.index)}
              onChange={(i) => select({ step: +i })}
              options={shots.map((x) => [String(x.index), x.label])}
            />
            <Button compact kind={marks ? 'soft' : 'border'} aria-pressed={marks} onClick={() => setMarks(!marks)}>
              <Focus size={14} />
              位置框
            </Button>
          </div>
          <div className="panels has-image">
            {pair.map((v) => (
              <article key={v.id} className="result-panel">
                <div className="result-head">
                  <strong>{v.label}</strong>
                  <CheckBadge state={check(f, v.id)} />
                </div>
                <div className="image-canvas">
                  <Screenshot frame={f} review={r} version={v} marked={marks} />
                </div>
                <div className="result-foot">
                  {f.regions?.[v.id]?.map((mark, i) => (
                    <span key={i}>
                      {mark.label} · 左 {fmt(mark.x * 100)}%　上 {fmt(mark.y * 100)}%
                    </span>
                  ))}
                  {!f.regions?.[v.id]?.length && '本步没有坐标框'}
                </div>
              </article>
            ))}
          </div>
          {labels.length > 0 && (
            <div className="table-shell measurements">
              <table className="table">
                <thead>
                  <tr>
                    <th>测量项</th>
                    <th>{pair[0]?.label}</th>
                    <th>{pair[1]?.label}</th>
                    <th>右侧减左侧</th>
                  </tr>
                </thead>
                <tbody>
                  {labels.map((k) => {
                    const before = a?.[k],
                      after = b?.[k],
                      d = before !== undefined && after !== undefined ? after - before : undefined
                    return (
                      <tr key={k}>
                        <td>{k}</td>
                        <td>{before ?? '—'}</td>
                        <td>{after ?? '—'}</td>
                        <td>{d === undefined ? '—' : (d > 0 ? '+' : '') + fmt(d)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="footnote">
            位置框的百分比相对于各自的截图左上角，图像缩放不改变记录。
            {labels.length ? '表格使用采样时的原始坐标。' : ''}
          </p>
        </>
      ) : (
        <Empty label="当前场景没有图片，请切换场景" />
      )}
      <SceneInfo />
    </>
  )
}
/** 改变相同宽度原图的混合比例。高度各自保留，不拉伸画面。 */
export function Layers() {
  const { review: r, scene: s, frame: f, cursor: c } = useSelection()
  const { show } = useReport()
  const [alpha, setAlpha] = useState(50)
  const [marks, setMarks] = useState(true)
  const [base, setBase] = useState(true)
  const sides = [c.left, c.right].map((id) => ({
    id,
    uri: imageOf(r, f.images?.[id]),
    title: r.versions.find((v) => v.id === id)!.label,
  }))
  return (
    <>
      <ChartTools />
      {sides.some((side) => side.uri) ? (
        <>
          <div className="layer-tools row wrap spread">
            <div className="row wrap">
              <Button compact kind={base ? 'soft' : 'border'} onClick={() => setBase(!base)} aria-pressed={base}>
                {base ? <Eye size={14} /> : <EyeOff size={14} />}
                {sides[0]!.title}
              </Button>
              <label className="row">
                <span>{sides[1]!.title}</span>
                <input
                  aria-label="上层不透明度"
                  type="range"
                  min="0"
                  max="100"
                  value={alpha}
                  onChange={(e) => setAlpha(+e.target.value)}
                />
                <output>{alpha}%</output>
              </label>
            </div>
            <Button compact kind={marks ? 'soft' : 'border'} aria-pressed={marks} onClick={() => setMarks(!marks)}>
              <Focus size={14} />
              标注
            </Button>
          </div>
          <div className="layers">
            <div className="layer-stack">
              {sides.map((v, i) =>
                v.uri ? (
                  <div
                    key={v.id}
                    className={'layer-image layer-' + i}
                    style={{ visibility: i === 0 && !base ? 'hidden' : undefined }}
                  >
                    <img alt={v.title + ' 原图'} src={v.uri} style={{ opacity: i ? alpha / 100 : 1 }} />
                    {marks &&
                      (!i || alpha > 0) &&
                      f.regions?.[v.id]?.map((b, j) => (
                        <i
                          className="region"
                          key={j}
                          title={v.title + ' · ' + b.label}
                          style={{
                            left: b.x * 100 + '%',
                            top: b.y * 100 + '%',
                            width: b.width * 100 + '%',
                            height: b.height * 100 + '%',
                          }}
                        />
                      ))}
                  </div>
                ) : null,
              )}
            </div>
            <div className="layer-info">
              {sides.map((v, i) => (
                <div key={v.id}>
                  <div className="row wrap">
                    <i className={cx('dot', i ? 'teal' : 'blue')} />
                    <strong>{v.title}</strong>
                    {v.uri ? (
                      <Button
                        compact
                        onClick={() => show({ id: 'zoom', uri: v.uri!, label: v.title + ' · ' + f.label })}
                      >
                        <Maximize2 size={12} />
                        原图
                      </Button>
                    ) : (
                      <small>未提供图像</small>
                    )}
                  </div>
                  <p>{plain(f.values[v.id])}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="footnote">两幅图按左上角和宽度对齐，原图纵横比不变。拖动滑杆可分辨文字重叠和位置变化。</p>
        </>
      ) : (
        <Empty label="本时刻没有截图" />
      )}
      <Timeline key={s.id} />
      <SceneInfo />
    </>
  )
}
/** 按报告给出的版本次序回看同一条输入。不推断这些版本都是同一分支的祖先。 */
export function HistoryView() {
  const { review: r, select, frame: f, scene: s } = useSelection()
  const [images, setImages] = useState(true)
  return (
    <>
      <ChartTools version={false}>
        {f.images && (
          <Button compact kind={images ? 'soft' : 'border'} onClick={() => setImages(!images)}>
            <Eye size={14} />
            显示截图
          </Button>
        )}
      </ChartTools>
      <div className="history-grid">
        {r.versions.map((v, i) => {
          const prev = r.versions[i - 1]
          const available = prev && f.values[prev.id] !== undefined && f.values[v.id] !== undefined
          const changed = available && !equal(f.values[prev.id], f.values[v.id])
          const type: Verdict = changed ? 'changed' : available ? 'same' : 'missing'
          return (
            <article key={v.id} className={cx('history-part', verdicts[type].tone)}>
              <div className="history-step">
                <i />
                {prev ? (
                  <span>{available ? (changed ? '结果改变' : '结果相同') : '记录不足'}</span>
                ) : (
                  <span>起始快照</span>
                )}
              </div>
              <div className="result-panel">
                <div className="result-head">
                  <strong>{v.label}</strong>
                  <CheckBadge state={check(f, v.id)} />
                </div>
                <Result review={r} scene={s} frame={f} version={v} hideImage={!images} compact />
                <div className="result-foot">
                  <code>{v.sha?.slice(0, 8) || v.note}</code>
                  {prev && (
                    <Button
                      compact
                      onClick={() => select({ view: 'compare', mode: 'versions', left: prev.id, right: v.id })}
                    >
                      相邻对照 <ArrowRight size={13} />
                    </Button>
                  )}
                </div>
              </div>
            </article>
          )
        })}
      </div>
      <p className="footnote">按记录提供的顺序排列，本地候选和后续快照不代表都已合入。</p>
      <Timeline key={s.id} />
      <SceneInfo />
    </>
  )
}
/** 对照模式以外的图片和列表视图。 */
export function Mapping() {
  const { cursor: c } = useSelection()
  if (c.view === 'B08') return <Spatial />
  if (c.view === 'C06') return <ListMap />
  if (c.view === 'E02') return <Layers />
  return <HistoryView />
}
