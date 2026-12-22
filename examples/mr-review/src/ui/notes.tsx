import { useState } from 'react'
import { ArrowUpRight, Check, Copy, Download, MessageSquare, Pencil, Search, Trash2 } from 'lucide-react'
import type { Annotation, Cursor } from '../core/types'
import { match, reference, sameRevision } from '../core/engine'
import { codeVersionLabel, noteMode, writeNotes } from '../core/personal'
import { Button, cx, Dialog, download, Empty, IconButton, Segmented, Select } from './atoms'
import { useHost } from './host'
import { PageHead } from './library'
import { copyText } from './shell'

/** 同一批注的跳转和导出都使用记录下来的版本与行号。 */
function Where({ position: p }: { position: Cursor }) {
  const { items } = useHost(),
    r = items.find((x) => sameRevision(x, p))
  const s = r?.scenes.find((x) => x.id === p.scene),
    f = s?.frames[p.step]
  return (
    <div className="note-position">
      <strong>
        {r ? r.repo + ' ' + reference(r) + ' · ' + r.title : p.review + ' · 原版未载入'}{' '}
        {p.revision && <code>{p.revision.split('..')[1]?.slice(0, 8)}</code>}
      </strong>
      {p.file ? (
        <code>
          {codeVersionLabel(r, p)} · {p.file}
          {p.line ? ' · L' + p.line : ''}
        </code>
      ) : p.view === 'structure' ? (
        <span>
          {p.flow && p.map !== 'classes'
            ? '数据流 · ' +
              (r?.structure?.flows.find((path) => path.id === p.flow)?.label || p.flow) +
              (p.hop ? ' · 时序第 ' + p.hop + ' 步' : '')
            : '类图 · ' +
              (p.edge
                ? r?.structure?.links[p.edge - 1]?.label
                : r?.structure?.nodes.find((n) => n.id === p.symbol)?.name || '整体关系')}
        </span>
      ) : p.view === 'findings' && p.finding ? (
        <span>{r?.findings?.[p.finding - 1]?.title}</span>
      ) : (
        s &&
        !['C02', 'C05', 'evidence'].includes(p.view) && (
          <span>
            {s.label} · {f?.label}{' '}
            {noteMode(p) === 'moments' && s.frames[p.peer] ? ' / ' + s.frames[p.peer]!.label : ''}
          </span>
        )
      )}
    </div>
  )
}
/** 在浏览器本地保存一条批注。删除必须再点一次确认，取消不会丢失原笔记。 */
export function NoteEditor({ position, quote, note }: { position: Cursor; quote?: string; note?: Annotation }) {
  const { setPrefs, show, notify } = useHost()
  const [kind, setKind] = useState(note?.kind || '待确认')
  const [body, setBody] = useState(note?.body || '')
  const [deleting, setDeleting] = useState(false)
  const excerpt = quote ?? note?.quote
  /** 按唯一 ID 单条写入，不覆盖其他记录。 */
  function save() {
    if (!body.trim()) return
    const next: Annotation = {
      id: note?.id || globalThis.crypto?.randomUUID?.() || String(Date.now()),
      position,
      body: body.trim(),
      kind,
      quote: excerpt,
      updated: new Date().toISOString(),
      done: !!note?.done,
    }
    setPrefs((p) => ({ ...p, notes: [next, ...p.notes.filter((v) => v.id !== next.id)] }))
    show()
    notify('批注已保存在本机')
  }
  /** 二次点击时移除当前批注。 */
  function remove() {
    if (!deleting) return setDeleting(true)
    setPrefs((p) => ({ ...p, notes: p.notes.filter((x) => x.id !== note?.id) }))
    show()
    notify('已移除这条批注')
  }
  return (
    <Dialog
      title={note ? '编辑批注' : '添加批注'}
      close={() => show()}
      footer={
        <>
          {note && (
            <Button className="start" kind="danger" onClick={remove}>
              <Trash2 size={14} />
              {deleting ? '确认删除' : '删除'}
            </Button>
          )}
          <Button onClick={() => show()}>取消</Button>
          <Button disabled={!body.trim()} kind="solid" onClick={save}>
            保存批注
          </Button>
        </>
      }
    >
      <Where position={position} />
      {excerpt && <pre>{excerpt}</pre>}
      <Segmented
        label="批注类型"
        current={kind}
        select={setKind}
        options={['待确认', '缺陷', '建议', '记录'].map((v) => [v, v])}
      />
      <textarea
        value={body}
        data-focus
        aria-label="批注内容"
        placeholder="写下问题、影响或复现条件…"
        rows={6}
        onChange={(e) => setBody(e.currentTarget.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') save()
        }}
      />
      <small>仅保存在当前浏览器。Ctrl + Enter 保存。</small>
    </Dialog>
  )
}
/** 从当前筛选范围导出审阅草稿，只包含明确选中的本地批注。 */
export function Notes() {
  const { items, prefs, setPrefs, at, show, notify } = useHost()
  const [q, setQ] = useState('')
  const [report, setReport] = useState('')
  const [state, setState] = useState<'all' | 'done' | 'todo'>('all')
  const found = prefs.notes.filter(
    (x) =>
      (!report || x.position.review === report) &&
      match(q, x.body, x.position.file, x.quote, x.kind, x.position.review) &&
      (state === 'all' || (x.done ? state === 'done' : state === 'todo')),
  )
  const markdown = writeNotes(found, items)
  return (
    <main className="page">
      <PageHead title="我的批注" count={found.length}>
        <Button
          kind="border"
          disabled={!found.length}
          onClick={() =>
            copyText(
              markdown,
              () => notify('已复制批注草稿'),
              () => show({ id: 'copy', label: '批注草稿', value: markdown }),
            )
          }
        >
          <Copy size={14} />
          复制草稿
        </Button>
        <Button kind="solid" disabled={!found.length} onClick={() => download('review-notes.md', markdown)}>
          <Download size={14} />
          导出批注
        </Button>
      </PageHead>
      <div className="list-tools row spread wrap">
        <Segmented
          label="处理状态"
          current={state}
          select={setState}
          options={[
            ['all', '全部'],
            ['todo', '未处理'],
            ['done', '已处理'],
          ]}
        />
        <div className="row wrap">
          <Select
            value={report}
            label="批注归属"
            onChange={setReport}
            options={[
              ['', '全部合并请求'],
              ...items.map((r) => [r.id, reference(r) + ' ' + r.title] as [string, string]),
            ]}
          />
          <div className="query-field">
            <Search size={14} />
            <input
              type="search"
              value={q}
              aria-label="搜索批注"
              placeholder="搜索批注或文件"
              onChange={(e) => setQ(e.currentTarget.value)}
            />
          </div>
        </div>
      </div>
      {found.length ? (
        <div className="note-list">
          {found.map((x) => (
            <article key={x.id} className={cx('note', x.done && 'done')}>
              <div className="row spread wrap">
                <div className="row">
                  <span className="tag personal">{x.kind}</span>
                  <time>{new Date(x.updated).toLocaleString('zh-CN', { hour12: false })}</time>
                </div>
                <div className="row">
                  <IconButton
                    icon={Pencil}
                    label="编辑批注"
                    onClick={() => show({ id: 'annotate', position: x.position, note: x })}
                  />
                  <Button
                    kind={x.done ? 'soft' : 'border'}
                    compact
                    onClick={() =>
                      setPrefs((p) => ({
                        ...p,
                        notes: p.notes.map((n) => (x.id === n.id ? { ...n, done: !n.done } : n)),
                      }))
                    }
                  >
                    <Check size={14} />
                    {x.done ? '已处理' : '标为已处理'}
                  </Button>
                </div>
              </div>
              <p>{x.body}</p>
              {x.quote && <pre>{x.quote}</pre>}
              <button className="note-link" onClick={() => at(x.position)}>
                <Where position={x.position} />
                <ArrowUpRight size={15} />
              </button>
            </article>
          ))}
        </div>
      ) : (
        <Empty icon={MessageSquare} label={prefs.notes.length ? '没有匹配的批注' : '暂时没有批注'}>
          <span>可在行为对照或具体代码行写下批注。</span>
        </Empty>
      )}
    </main>
  )
}
