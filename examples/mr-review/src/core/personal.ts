import type { Annotation, Cursor, Review } from './types'
import { fragment } from './routes'
import { display, reference, selectionsFor, sameRevision } from './engine'
import type { CompareMode } from './types'

/** 批注和标签属于审阅者，导入的原始记录不会被覆盖。 */
export interface Preferences {
  notes: Annotation[]
  checked: string[]
  stars: string[]
  labels: Record<string, string[]>
  theme: 'light' | 'dark' | 'auto'
  rail: boolean
  recent: Record<string, Cursor>
}
export const initialPreferences: Preferences = {
  notes: [],
  checked: [],
  stars: [],
  labels: {},
  theme: 'light',
  rail: true,
  recent: {},
}

/** localStorage 不可用时照常在内存里审阅。 */
export function readPreferences(key: string): Preferences {
  try {
    const v = JSON.parse(window.localStorage.getItem(key) || '{}')
    if (!v || typeof v !== 'object') return initialPreferences
    return {
      ...initialPreferences,
      ...v,
      notes: Array.isArray(v.notes) ? v.notes : [],
      checked: Array.isArray(v.checked) ? v.checked : [],
      stars: Array.isArray(v.stars) ? v.stars : [],
      recent: v.recent || {},
      labels: v.labels || {},
    }
  } catch {
    return initialPreferences
  }
}
/** 从原始补丁或带有版本的片段确定代码端，不能跟随行为对照的临时左右顺序。 */
export function codeVersionLabel(r: Review | undefined, p: Cursor) {
  const explicit = p.view === 'C05' && p.source ? r?.sources.find((s) => s.id === p.source)?.version : undefined
  return (
    r?.versions.find((v) => v.id === explicit)?.label ||
    r?.versions[p.side === 'left' ? 0 : 1]?.label ||
    (p.side === 'left' ? '改动前' : '改动后')
  )
}
/** 单独打开固定视图的链接即使未指定 mode，也应按该图的实际列导出。 */
export function noteMode(p: Cursor): CompareMode {
  if (p.view === 'C09') return 'moments'
  if (['C03', 'B09', 'B10', 'E07'].includes(p.view)) return 'all'
  if (p.view === 'C04') return 'expected'
  return p.view === 'compare' ? p.mode : 'versions'
}
/** 从一组批注生成可提交给作者或其他模型的 Markdown 草稿，不自动发送。 */
export function writeNotes(notes: Annotation[], reports: Review[], url = '') {
  const lines = ['# 审阅批注', '']
  for (const note of notes) {
    const p = note.position
    const r = reports.find((x) => sameRevision(x, p))
    const scene = r?.scenes.find((x) => x.id === p.scene)
    const f = scene?.frames[p.step]
    const title = [r ? r.repo + ' ' + reference(r) : p.review, r?.title].filter(Boolean).join(' · ')
    lines.push('## ' + title, '', note.kind + ' · ' + (note.done ? '已处理' : '未处理'), '')
    if (p.revision)
      lines.push(
        '对应提交 ' +
          p.revision
            .split('..')
            .map((x) => x.slice(0, 10) || '未知')
            .join(' → '),
        '',
      )
    if (p.file)
      lines.push(
        '位置 ' + codeVersionLabel(r, p) + ' · \u0060' + p.file + (p.line ? '#L' + p.line : '') + '\u0060',
        '',
      )
    else if (p.view === 'structure' && r?.structure) {
      const flow = p.map === 'classes' ? undefined : r.structure.flows.find((f) => f.id === p.flow)
      const edge = flow ? flow.steps[(p.hop || 1) - 1] : r.structure.links[(p.edge || 0) - 1]
      /** 在导出的批注里保留端点名称和传递内容。 */
      const name = (id?: string) => r.structure?.nodes.find((n) => n.id === id)?.name || id || '整体关系'
      lines.push(
        (flow ? '数据流 · ' + flow.label : '类图') +
          ' · ' +
          (edge ? name(edge.from) + ' → ' + name(edge.to) + ' · ' + edge.label : name(p.symbol)),
        '',
      )
    } else if (p.view === 'findings' && p.finding && r?.findings?.[p.finding - 1]) {
      lines.push('审阅发现 · ' + r.findings[p.finding - 1]!.title, '')
    } else if (r && scene && f && !['C02', 'C05', 'evidence'].includes(p.view)) {
      const mode = noteMode(p)
      const moments = mode === 'moments'
      lines.push(moments ? scene.label : scene.label + ' · ' + f.label, '')
      if (!moments && f.policy !== 'observe' && f.expected !== undefined)
        lines.push('- 预期为 ' + display(f.expected, f.unit))
      for (const { version, index } of selectionsFor(r, p, mode)) {
        const step = scene.frames[index]
        const prefix = moments ? '第 ' + (index + 1) + ' 步 · ' + (step?.label || '') + ' · ' : ''
        const expected =
          moments && step?.policy !== 'observe' && step?.expected !== undefined
            ? '，预期为 ' + display(step.expected, step.unit)
            : ''
        lines.push(
          '- ' + prefix + version.label + ' 为 ' + display(step?.values[version.id], step?.unit) + expected,
        )
      }
      lines.push('')
    }
    if (note.quote) lines.push('> ' + note.quote.replaceAll('\n', '\n> '), '')
    lines.push(note.body, '')
    if (r?.url) lines.push('[合并请求](' + r.url + ')')
    if (url && r) lines.push('[回到证据](' + url + fragment({ page: 'detail', position: p }) + ')')
    lines.push('')
  }
  return lines.join('\n')
}
