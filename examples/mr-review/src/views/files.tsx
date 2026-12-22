import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronRight, FileCode2, Folder, FolderOpen, Search } from 'lucide-react'
import { parsePatch } from '../core/diff'
import type { FileChange } from '../core/diff'
import { fileBranches, treemap } from '../core/areas'
import type { FileBranch } from '../core/areas'
import { Button, cx, Empty, Segmented, Select } from '../ui/atoms'
import { useReport } from '../ui/host'
import { Hit, palette, Plot, shorten } from './plot'

/** 按真实路径展示子级，目录节点统计其下所有变更的文本行。 */
function Branch({
  node,
  depth = 0,
  hidden,
  toggle,
}: {
  node: FileBranch
  depth?: number
  hidden: string[]
  toggle: (key: string) => void
}) {
  const { select } = useReport()
  const folded = hidden.includes(node.path)
  const Icon = node.leaf ? FileCode2 : folded ? Folder : FolderOpen
  const stats = node.files.reduce((a, f) => ({ added: a.added + f.added, removed: a.removed + f.removed }), {
    added: 0,
    removed: 0,
  })
  const ordered = [...node.children].sort(
    (a, b) => Number(!!a.leaf) - Number(!!b.leaf) || a.label.localeCompare(b.label),
  )
  return (
    <div className="branch" style={{ '--depth': Math.min(depth, 9) } as React.CSSProperties}>
      <button
        title={node.path}
        aria-expanded={node.leaf ? undefined : !folded}
        onClick={() =>
          node.leaf
            ? select({ view: 'C02', file: node.leaf.path, line: undefined, side: undefined })
            : toggle(node.path)
        }
      >
        <Icon size={16} />
        <span>{node.label}</span>
        {!node.leaf && <small>{node.files.length} 项</small>}
        <span className="added">+{stats.added}</span>
        <span className="removed">−{stats.removed}</span>
        {node.leaf ? (
          <ArrowUpRight size={14} />
        ) : (
          <ChevronRight size={14} style={{ transform: folded ? 'none' : 'rotate(90deg)' }} />
        )}
      </button>
      {!folded &&
        ordered.map((x) => <Branch key={x.path} node={x} depth={depth + 1} hidden={hidden} toggle={toggle} />)}
    </div>
  )
}
/** 按增、删或总改动面积浏览文件，保留所有文件供精确选择。 */
function Area({ files }: { files: FileChange[] }) {
  const { cursor: c, select } = useReport()
  const [metric, setMetric] = useState<'sum' | 'add' | 'remove'>('sum')
  /** 零行文件的面积为零，不通过放大占位改变相对比例。 */
  function measure(f: FileChange) {
    return metric === 'add' ? f.added : metric === 'remove' ? f.removed : f.added + f.removed
  }
  const rects = treemap(files, measure)
  const current = files.find((f) => f.path === c.file) || rects[0]?.file || files[0]!
  const sum = rects.reduce((n, v) => n + v.weight, 0)
  /** 切换变更文件，同时清除上一文件的行号和版本定位。 */
  const focus = (file: string) => select({ file, line: undefined, side: undefined }, true)
  return (
    <>
      <div className="row wrap spread control-row">
        <Segmented
          label="面积依据"
          current={metric}
          select={setMetric}
          options={[
            ['sum', '全部增删'],
            ['add', '只看新增'],
            ['remove', '只看删除'],
          ]}
        />
        <Select
          label="按文件定位"
          value={current.path}
          options={files.map((x) => [x.path, x.path.split('/').at(-1)!])}
          onChange={focus}
        />
      </div>
      {rects.length ? (
        <Plot
          width={924}
          height={434}
          min={575}
          label="文件变更行数树状矩形图"
          after={
            '总计 ' +
            sum +
            ' 行。面积只表示行数，颜色用于区分文件。' +
            (files.length - rects.length) +
            ' 个零行文件可用上方菜单选择。'
          }
        >
          {rects.map(({ x, y, w, h, weight, file: f }, i) => {
            const picked = current === f
            const label = f.path.split('/').at(-1)!
            const color = palette[i % palette.length]
            return (
              <Hit key={f.path} title={f.path + ' · ' + weight + ' 行'} onPick={() => focus(f.path)}>
                <rect
                  x={x + 12}
                  y={y + 12}
                  width={w}
                  height={h}
                  rx={Math.min(w / 4, h / 4, 7)}
                  fill={color}
                  fillOpacity={picked ? 0.6 : 0.32}
                  stroke={picked ? 'var(--accent)' : 'var(--surface)'}
                  strokeWidth={picked ? 2.7 : 2}
                />
                {w > 56 && h > 24 && (
                  <text
                    x={x + w / 2 + 12}
                    y={y + h / 2 + (h > 61 ? 6 : 16)}
                    textAnchor="middle"
                    style={{ fontWeight: 600 }}
                  >
                    {shorten(label, (w - 26) / 14)}
                  </text>
                )}
                {w > 82 && h > 61 && (
                  <text x={x + w / 2 + 12} y={y + h / 2 + 28} textAnchor="middle">
                    {weight} · {((100 * weight) / sum).toFixed(1)}%
                  </text>
                )}
              </Hit>
            )
          })}
        </Plot>
      ) : (
        <Empty label="该口径下没有文本行改动" />
      )}
      <div className="point-info">
        <div className="row spread wrap">
          <code>{current.path}</code>
          <div className="row">
            <b className="added">+{current.added}</b>
            <b className="removed">−{current.removed}</b>
            <Button kind="border" onClick={() => select({ view: 'C02', file: current.path, line: undefined })}>
              看改动 <ArrowUpRight size={14} />
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
/** 文件树和变更矩形图始终读取同一份补丁。 */
export function Files() {
  const { review: r, cursor: c } = useReport()
  const files = useMemo(() => parsePatch(r.patch || ''), [r.patch])
  const [q, setQ] = useState('')
  const [hidden, setHidden] = useState<string[]>([])
  const filtered = files.filter((f) => f.path.toLowerCase().includes(q.toLowerCase()))
  if (!files.length) return <Empty label="未记录变更文件" />
  if (c.view === 'B07') return <Area files={files} />
  return (
    <>
      <div className="row wrap spread control-row">
        <div className="query-field">
          <Search size={14} />
          <input
            type="search"
            value={q}
            placeholder="搜索文件路径"
            aria-label="搜索文件路径"
            onChange={(e) => {
              setQ(e.currentTarget.value)
              setHidden([])
            }}
          />
        </div>
        <div className="row">
          <Button compact kind="border" onClick={() => setHidden([])}>
            全部展开
          </Button>
          <Button
            compact
            onClick={() =>
              setHidden(
                fileBranches(filtered)
                  .children.filter((n) => !n.leaf)
                  .map((n) => n.path),
              )
            }
          >
            收起目录
          </Button>
        </div>
      </div>
      <div className={cx('tree-browser', !filtered.length && 'no-files')}>
        {filtered.length ? (
          <Branch
            node={fileBranches(filtered)}
            hidden={hidden}
            toggle={(key) => setHidden(hidden.includes(key) ? hidden.filter((x) => x !== key) : [...hidden, key])}
          />
        ) : (
          <Empty label="没有匹配的文件路径" />
        )}
      </div>
    </>
  )
}
