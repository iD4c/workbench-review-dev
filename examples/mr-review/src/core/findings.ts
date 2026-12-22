import type { Finding, FindingAnchor, Review, Scene, Source, Verdict } from './types'
import { cursorFor, reference } from './engine'

/** 保留审阅者提供的类型。色彩只用于快速区分，不自动替他做分类。 */
export function category(kind?: string): Verdict {
  const map = new Map<string, Verdict>([
    ['仍有偏差', 'open'],
    ['新增偏差', 'regressed'],
    ['待确认', 'changed'],
    ['修复验证', 'fixed'],
  ])
  return map.get(kind || '') || 'observe'
}
/** 读取可选的归纳说明。引用失效时保留说明，精确提示是哪条记录。 */
export function readFindings(value: unknown, scenes: Scene[], sources: Source[], warnings: string[]): Finding[] {
  if (!Array.isArray(value)) return []
  /** 仅将文字解释为简短分类或标题。 */
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : undefined)
  return value.flatMap((raw, i) => {
    const f = typeof raw === 'string' ? { title: raw } : raw
    if (!f || !text(f.title)) return []
    const ids = [...new Set<string>(Array.isArray(f.sources) ? f.sources : f.source ? [f.source] : [])]
    const anchors: FindingAnchor[] = []
    const refs = Array.isArray(f.anchors) ? f.anchors : f.scene ? [f] : []
    for (const [j, ref] of refs.entries()) {
      const a = typeof ref === 'string' ? { scene: ref } : ref
      const scene = scenes.find((s) => s.id === a?.scene)
      const step = Number(a?.step ?? 1)
      const peer = Number(a?.peer) || undefined
      if (!scene || !scene.frames[step - 1] || (peer && !scene.frames[peer - 1])) {
        warnings.push(
          '第 ' +
            (i + 1) +
            ' 条发现的第 ' +
            (j + 1) +
            ' 个位置没有对应记录。请检查场景 ' +
            String(a?.scene) +
            ' 和步骤 ' +
            step +
            '。',
        )
        continue
      }
      anchors.push({
        scene: scene.id,
        step,
        peer,
        view: text(a.view),
        label: text(a.label),
        left: text(a.left),
        right: text(a.right),
        mode: ['moments', 'all', 'versions', 'expected'].includes(a.mode) ? a.mode : undefined,
      })
    }
    const good = ids.filter((id) => sources.some((s) => s.id === id))
    if (ids.length !== good.length) warnings.push('第 ' + (i + 1) + ' 条发现缺少部分源码引用，其他位置仍可打开。')
    return [
      {
        title: text(f.title)!,
        body: text(f.body),
        advice: text(f.advice),
        kind: text(f.kind) || '记录',
        anchors,
        sources: good,
      },
    ]
  })
}
/** 报告里的步骤从 1 开始，转为工作台内部统一的位置。 */
export function anchorPosition(r: Review, a?: FindingAnchor) {
  if (!a) return cursorFor(r)
  return cursorFor(r, {
    scene: a.scene,
    step: (a.step || 1) - 1,
    peer: a.peer === undefined ? undefined : a.peer - 1,
    view: a.view || 'compare',
    mode: a.mode || 'versions',
    left: a.left,
    right: a.right,
  })
}
/** 复制一条可读的评审草稿，保留事实、建议及引用行号。 */
export function findingText(r: Review, f: Finding) {
  const rows = ['**' + (f.kind || '记录') + ' · ' + f.title + '**', '', f.body]
  if (f.advice) rows.push('', '建议' + (f.advice.startsWith('建议') ? f.advice.slice(2) : f.advice))
  for (const a of f.anchors || []) {
    const scene = r.scenes.find((x) => x.id === a.scene)
    rows.push(
      '- ' +
        (scene?.label || a.scene) +
        ' · 第 ' +
        (a.step || 1) +
        ' 步' +
        (a.peer ? ' 与第 ' + a.peer + ' 步' : ''),
    )
  }
  for (const key of f.sources || []) {
    const s = r.sources.find((x) => x.id === key)
    if (s) rows.push('- \u0060' + s.path + '#L' + s.start + (s.end ? '-L' + s.end : '') + '\u0060')
  }
  return rows.join('\n') + '\n\n' + (r.url ? '[' + reference(r) + '](' + r.url + ')' : reference(r))
}
