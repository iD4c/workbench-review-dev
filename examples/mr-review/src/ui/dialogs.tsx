import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Download,
  FileCode2,
  FileDown,
  FileJson,
  FileText,
  FileUp,
  GitPullRequest,
  Image,
  Plus,
  Search,
  Table,
  Tag as TagIcon,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { facets, match, plain, reference, sameRevision, verdictOrder } from '../core/engine'
import type { Cursor, Review } from '../core/types'
import { loadReviews, toSpec } from '../core/normalize'
import { reportMarkdown, reportCsv } from '../core/export'
import { useHost } from './host'
import { FilterForm, inLibrary } from './library'
import { NoteEditor } from './notes'
import { Badge, Button, cx, Dialog, download, Empty, IconButton, Identifier, Outcome, Tag } from './atoms'
import { Inspect } from '../views/compare'

/** 统一搜索 MR、场景、事件、标签、输出值和源码文件，按上下键直接跳到结果。 */
function Finder() {
  const { items, prefs, show, open } = useHost()
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const current = useRef<HTMLButtonElement>(null)
  const matches: { r: Review; pos?: Partial<Cursor>; title: string; detail: string }[] = []
  for (const r of items) {
    const keys = [r.repo, reference(r), r.title]
    if (match(q, keys, r.summary, Object.values(facets(r, prefs.labels[r.id]))))
      matches.push({ r, title: r.title, detail: r.repo })
    if (!q.trim()) continue
    for (const s of r.scenes) {
      const f = s.frames.find((f) =>
        match(
          q,
          keys,
          s.id,
          s.label,
          s.tags,
          s.note,
          f.label,
          f.event,
          plain(s.input),
          Object.values(f.values).map(plain),
        ),
      )
      if (f)
        matches.push({
          r,
          pos: { scene: s.id, step: f.index, view: 'compare', mode: 'versions' },
          title: s.label,
          detail: r.title + ' · ' + f.label,
        })
    }
    for (const [i, f] of (r.findings || []).entries())
      if (match(q, keys, f.kind, f.title, f.body))
        matches.push({
          r,
          pos: { view: 'findings', finding: i + 1 },
          title: f.title,
          detail: f.kind + ' · 审阅发现',
        })
    for (const s of r.sources)
      if (match(q, keys, s.path, s.note))
        matches.push({
          r,
          pos: { view: 'C05', source: s.id },
          title: s.path.split('/').at(-1)!,
          detail: 'L' + s.start + ' · ' + s.note,
        })
  }
  const active = Math.min(idx, matches.length - 1)
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' })
  }, [active, q])
  return (
    <Dialog title="快速搜索" close={() => show()}>
      <div className="query-field big">
        <Search size={18} />
        <input
          type="search"
          data-focus
          aria-label="全局搜索"
          placeholder="搜索 MR、场景、结果、事件或源码…"
          value={q}
          onChange={(e) => {
            setQ(e.currentTarget.value)
            setIdx(0)
          }}
          onKeyDown={(e) => {
            if (!matches.length || e.nativeEvent.isComposing) return
            if (e.key === 'Enter') {
              const m = matches[active]!
              open(m.r, m.pos)
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setIdx((matches.length + active + (e.key === 'ArrowDown' ? 1 : -1)) % matches.length)
            }
          }}
        />
      </div>
      <div className="pick-list">
        {matches.map(({ r, pos, title, detail }, i) => (
          <button
            key={i}
            ref={i === active ? current : null}
            className={cx(i === active && 'selected')}
            onClick={() => open(r, pos)}
          >
            {pos?.source ? <FileCode2 size={16} /> : pos ? <ArrowRight size={16} /> : <GitPullRequest size={16} />}
            <span>
              <b>{title}</b>
              <small>
                {reference(r)} · {detail}
              </small>
            </span>
            <ChevronRight size={14} />
          </button>
        ))}
        {!matches.length && <Empty label="没有找到相关记录" />}
      </div>
      <small>↑ ↓ 移动　Enter 打开　Esc 关闭</small>
    </Dialog>
  )
}
/** 记录仅在本标签页内加入，支持多份文件、剪贴板和简单的场景列表。 */
function Importer() {
  const { show, add, open, setFilters, setQuery, setOnly, notify } = useHost()
  const [text, setText] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [pending, setPending] = useState<Review[]>([])
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  /** 保留可用的报告，把其它文件的错误分开指出。 */
  function finish(list: Review[]) {
    if (!list.length) return
    const added = add(list)
    setQuery('')
    setOnly('all')
    if (added.length === 1) open(added[0]!, {})
    else setFilters({}, 'reviews')
    notify('已临时载入 ' + added.length + ' 份审阅')
  }
  /** 独立读取每个 JSON 或 Git 补丁，不执行其中的内容。 */
  async function read(files: File[] = []) {
    setBusy(true)
    const failures: string[] = [],
      ok: Review[] = []
    const contents = files.length ? files : [new File([text], '粘贴内容')]
    for (const file of contents) {
      try {
        const raw = (await file.text()).replace(/^\uFEFF/, '')
        const data = /^(?:diff --git |--- .+\r?\n\+\+\+ )/.test(raw)
          ? { title: file.name === '粘贴内容' ? '粘贴的补丁' : file.name, patch: raw }
          : JSON.parse(raw)
        const result = loadReviews(data)
        ok.push(...result.reviews)
        failures.push(...result.errors.map((x) => file.name + ' · ' + x))
      } catch (error) {
        failures.push(file.name + ' · 无法读取。' + (error as Error).message)
      }
    }
    if (!failures.length && !ok.length) failures.push('没有找到审阅记录。可以粘贴一组场景或一份 Git 补丁。')
    setBusy(false)
    setErrors(failures)
    setPending(ok)
    if (!failures.length) finish(ok)
  }
  return (
    <Dialog
      title="导入记录"
      close={() => show()}
      footer={
        <>
          <Button onClick={() => show()}>取消</Button>
          {pending.length > 0 && errors.length > 0 ? (
            <Button kind="solid" onClick={() => finish(pending)}>
              只导入可用的 {pending.length} 份
            </Button>
          ) : (
            <Button kind="solid" disabled={busy || !text.trim()} onClick={() => read()}>
              载入粘贴内容
            </Button>
          )}
        </>
      }
    >
      <button
        className="drop-area"
        onClick={() => input.current?.click()}
        disabled={busy}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          read([...e.dataTransfer.files])
        }}
      >
        <FileUp size={24} />
        <strong>选择文件或拖到这里</strong>
        <span>支持多份 JSON、.diff 和 .patch 文件</span>
      </button>
      <input
        type="file"
        hidden
        multiple
        ref={input}
        accept=".json,.patch,.diff"
        onChange={(e) => {
          const parts = [...(e.target.files || [])]
          if (parts.length) read(parts)
          e.target.value = ''
        }}
      />
      <label className="input-label">或直接粘贴</label>
      <textarea
        rows={6}
        value={text}
        spellCheck={false}
        className="monospace"
        aria-label="审阅 JSON 或补丁"
        onChange={(e) => {
          setText(e.target.value)
          setPending([])
          setErrors([])
        }}
        placeholder={
          '{\n  "title": "新合并请求",\n  "cases": [\n    {"label":"刷新","expected":1,"before":0,"after":1}\n  ]\n}'
        }
      />
      {errors.map((message, i) => (
        <p key={i} className="warning">
          {message}
        </p>
      ))}
      <small>文件只在本机读取。临时导入的记录刷新后会清空，可导出为独立网页。</small>
    </Dialog>
  )
}
/** 标签按本地偏好独立保存，不会改动报告内容。 */
function ManageTags({ review: r }: { review: Review }) {
  const { prefs, setPrefs, show, notify } = useHost()
  const [list, setList] = useState(prefs.labels[r.id] || [])
  const [text, setText] = useState('')
  const suggestions = [
    ...new Set([...Object.values(prefs.labels).flat(), '本周复查', '待补测试', '待确认需求', '可复用样例']),
  ].filter((s) => !list.includes(s))
  /** 同时接受中英文逗号、换行和单条标签。 */
  function merge() {
    const extra = text
      .split(/[,，\n]/)
      .map((v) => v.trim())
      .filter(Boolean)
    return [...new Set([...list, ...extra])]
  }
  return (
    <Dialog
      title="管理本地标签"
      close={() => show()}
      footer={
        <>
          <Button onClick={() => show()}>取消</Button>
          <Button
            kind="solid"
            onClick={() => {
              setPrefs((p) => ({ ...p, labels: { ...p.labels, [r.id]: merge() } }))
              show()
              notify('已保存这份审阅的标签')
            }}
          >
            保存标签
          </Button>
        </>
      }
    >
      <div className="row wrap">
        <Identifier review={r} />
        <strong>{r.title}</strong>
      </div>
      <div className="row wrap">
        {list.map((t) => (
          <Tag key={t} name={t} group="我的标签" active onClick={() => setList(list.filter((v) => v !== t))} />
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          setList(merge())
          setText('')
        }}
      >
        <input
          className="text-input grow"
          aria-label="标签名称"
          placeholder="输入标签，多个可以用逗号分开"
          data-focus
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
        />
        <Button type="submit" kind="border" disabled={!text.trim()}>
          <Plus size={15} />
          添加
        </Button>
      </form>
      {suggestions.length > 0 && (
        <div className="row wrap">
          <TagIcon size={14} />
          {suggestions.map((s) => (
            <Tag name={s} key={s} onClick={() => setList([...list, s])} />
          ))}
        </div>
      )}
      <small>点击已加标签可以移除。保存后可在审阅列表按「我的标签」筛选。</small>
    </Dialog>
  )
}
/** 一次选择多个筛选条件，取消不改变原列表。 */
function FilterDialog() {
  const { filters, setFilters, show, items, prefs, only, query, route } = useHost()
  const fromList = route.page === 'reviews'
  const [value, change] = useState(fromList ? filters : {})
  const n = items.filter((r) => inLibrary(r, prefs, fromList ? only : 'all', fromList ? query : '', value)).length
  return (
    <Dialog
      title="标签筛选"
      close={() => show()}
      footer={
        <>
          <Button className="start" onClick={() => change({})}>
            清空条件
          </Button>
          <Button onClick={() => show()}>取消</Button>
          <Button kind="solid" onClick={() => setFilters(value, fromList ? undefined : 'reviews')}>
            应用筛选 · {n} 份
          </Button>
        </>
      }
    >
      <small>同一组命中任意一项即可，不同组需要同时满足。</small>
      <FilterForm filter={value} change={change} />
    </Dialog>
  )
}
/** 导出单独一份记录，明确提示材料和个人笔记是否包含在内。 */
function Exporter({ r }: { r: Review }) {
  const { standalone, prefs, show, isImported, remove } = useHost()
  const [withNotes, setNotes] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const notes = prefs.notes.filter((n) => sameRevision(r, n.position))
  const name = r.id
  /** 触发浏览器下载并关闭选择器。 */
  function save(extension: string, content: string, mime?: string) {
    download(name + extension, content, mime)
    show()
  }
  return (
    <Dialog title="导出审阅" close={() => show()}>
      <div className="row wrap">
        <Identifier review={r} />
        <strong>{r.title}</strong>
      </div>
      <div className="pick-list exports">
        {standalone && (
          <button onClick={() => save('.html', standalone([r]), 'text/html;charset=utf-8')}>
            <Image size={19} />
            <span>
              <b>独立网页</b>
              <small>只含这份报告，双击可用，交互和截图保留</small>
            </span>
            <Download size={16} />
          </button>
        )}
        <button onClick={() => save('.review.json', JSON.stringify(toSpec(r), null, 2), 'application/json')}>
          <FileJson size={19} />
          <span>
            <b>审阅数据</b>
            <small>JSON · 重新导入或作为新的样例</small>
          </span>
          <Download size={16} />
        </button>
        <button onClick={() => save('.md', reportMarkdown(r, withNotes ? notes : []))}>
          <FileText size={19} />
          <span>
            <b>审阅摘要</b>
            <small>Markdown · 版本、测试、偏差和源码依据</small>
          </span>
          <Download size={16} />
        </button>
        {r.scenes.length > 0 && (
          <button onClick={() => save('.csv', reportCsv(r), 'text/csv;charset=utf-8')}>
            <Table size={19} />
            <span>
              <b>实测明细</b>
              <small>CSV · 每个时刻一行，保留所有版本</small>
            </span>
            <Download size={16} />
          </button>
        )}
        {r.patch && (
          <button onClick={() => save('.diff', r.patch! + '\n')}>
            <FileCode2 size={19} />
            <span>
              <b>原始改动</b>
              <small>Git 统一差异文件</small>
            </span>
            <Download size={16} />
          </button>
        )}
        {r.downloads?.map((file, i) => (
          <button key={i} onClick={() => download(file.filename, file.content)}>
            <FileDown size={19} />
            <span>
              <b>{file.label}</b>
              <small>{file.filename}</small>
            </span>
            <Download size={16} />
          </button>
        ))}
      </div>
      {notes.length > 0 && (
        <label className="row">
          <input type="checkbox" checked={withNotes} onChange={(e) => setNotes(e.target.checked)} />在 Markdown
          中包含本机的 {notes.length} 条批注
        </label>
      )}
      <small>文件可能包含项目源码、链接和截图，分享前请检查内容。</small>
      {isImported(r.id) && (
        <Button kind="danger" onClick={() => (confirm ? remove(r) : setConfirm(true))}>
          <Trash2 size={14} />
          {confirm ? '确认从当前页面移除' : '移除临时记录'}
        </Button>
      )}
    </Dialog>
  )
}
/** 使用原始像素比例或适合窗口的尺寸查看截图。 */
function Photo({ label, uri }: { label: string; uri: string }) {
  const { show } = useHost()
  const [scale, setScale] = useState(0)
  return (
    <Dialog
      title={label}
      size="photo"
      close={() => show()}
      footer={
        <>
          <Button compact kind={!scale ? 'soft' : 'plain'} onClick={() => setScale(0)}>
            适应窗口
          </Button>
          <IconButton
            label="缩小"
            icon={ZoomOut}
            disabled={scale === 0.5}
            onClick={() => setScale(Math.max(0.5, (scale || 1) - 0.5))}
          />
          <Button compact onClick={() => setScale(1)}>
            {scale ? scale * 100 + '%' : '原始尺寸'}
          </Button>
          <IconButton
            label="放大"
            icon={ZoomIn}
            disabled={scale >= 5}
            onClick={() => setScale(Math.min(5, (scale || 1) + 0.5))}
          />
          <a className="btn border" href={uri} download={label + '.' + uri.split(';')[0]?.split('/')[1]}>
            <Download size={14} />
            保存原图
          </a>
        </>
      }
    >
      <div className={cx('zoom', !scale && 'fit')}>
        <img alt={label} src={uri} style={{ zoom: scale || 1 }} />
      </div>
    </Dialog>
  )
}
/** 给出与统计口径和操作直接相关的简短说明。 */
function Help({ keys }: { keys: boolean }) {
  const { show, clearPreferences } = useHost()
  const [confirmClear, setConfirmClear] = useState(false)
  return (
    <Dialog title={keys ? '快捷操作' : '使用说明'} close={() => show()}>
      {keys ? (
        <div className="keys">
          {[
            ['Ctrl + K', '查找报告、场景和源码'],
            ['←　→', '在事件回放中逐步检查'],
            ['Ctrl + Enter', '保存当前批注'],
            ['Esc', '关闭弹窗或导航'],
            ['?', '打开快捷操作'],
          ].map(([k, v]) => (
            <div className="row spread" key={k}>
              <kbd>{k}</kbd>
              <span>{v}</span>
            </div>
          ))}
        </div>
      ) : (
        <>
          <p>
            从一条合并请求进入「行为对照」。沿时间线重放同一输入，或在「测试矩阵」点进具体时刻。「证据」里列出了版本、方法和测试范围。
          </p>
          <div className="keys">
            {verdictOrder.map((k) => (
              <div className="row" key={k}>
                <Badge state={k} />
                <span>
                  {
                    {
                      regressed: '原来符合预期，新版偏离。',
                      open: '两版都偏离了独立预期。',
                      missing: '至少一个版本缺少结果。',
                      changed: '结果有变化，预期还未确定。',
                      fixed: '原来偏离预期，新版符合。',
                      same: '两版都符合预期。',
                      observe: '没有独立预期，两版结果一样。',
                    }[k]
                  }
                </span>
              </div>
            ))}
          </div>
          <p>
            颜色条记录采样次数。同一问题可能出现多次，无法直接推断缺陷数、测试覆盖率或能否合入。交换版本会改变对照方向。
          </p>
          <p>
            批注、收藏和已看记录保存在本机浏览器。导入的文件不上传，刷新后需重新导入。打开原始请求时将访问对应代码平台。
          </p>
        </>
      )}
      <Button kind="border" onClick={() => show({ id: keys ? 'about' : 'help' })}>
        {keys ? '查看使用说明' : '查看快捷操作'}
      </Button>
      {!keys &&
        (confirmClear ? (
          <>
            <p>将清除本页的批注、收藏、个人标签、设置和阅读记录。需要保留的批注请先导出。</p>
            <div className="row">
              <Button kind="border" onClick={() => setConfirmClear(false)}>
                取消
              </Button>
              <Button kind="danger" onClick={clearPreferences}>
                确认清除
              </Button>
            </div>
          </>
        ) : (
          <Button onClick={() => setConfirmClear(true)}>清除本页个人数据</Button>
        ))}
    </Dialog>
  )
}
/** 统一管理所有弹窗，避免在各个业务视图重复处理焦点、关闭和持久化。 */
export function Dialogs() {
  const { overlay: o, show, items, open, active } = useHost()
  if (!o) return null
  switch (o.id) {
    case 'search':
      return <Finder />
    case 'import':
      return <Importer />
    case 'filters':
      return <FilterDialog />
    case 'tags':
      return <ManageTags review={o.review} />
    case 'export':
      return active ? <Exporter r={active} /> : null
    case 'annotate':
      return <NoteEditor {...o} />
    case 'inspect':
      return (
        <Dialog size="wide" title="原始记录" close={() => show()}>
          <Inspect version={o.version} step={o.step} />
        </Dialog>
      )
    case 'zoom':
      return <Photo {...o} />
    case 'copy':
      return (
        <Dialog title={o.label} close={() => show()}>
          <textarea readOnly rows={6} value={o.value} data-focus onFocus={(e) => e.target.select()} />
          <small>按 Ctrl + C 复制选中的内容。</small>
        </Dialog>
      )
    case 'choose':
      return (
        <Dialog title="切换合并请求" close={() => show()}>
          <div className="pick-list">
            {items.map((r) => (
              <button key={r.id} onClick={() => open(r)} className={cx(r.id === o.review?.id && 'selected')}>
                <span>
                  <Identifier review={r} />
                  <b>{r.title}</b>
                </span>
                <Outcome review={r} />
                {o.review?.id === r.id ? <Check size={16} /> : <ChevronRight size={16} />}
              </button>
            ))}
          </div>
        </Dialog>
      )
    default:
      return <Help keys={o.id === 'help'} />
  }
}
