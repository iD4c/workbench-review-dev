import type { Extension } from './host'
import type { CompareMode, Cursor, Review } from '../core/types'
import { capabilities, catalog, suitable } from '../core/catalog'
import { cursorFor } from '../core/engine'

/** 仅有可信扩展才允许执行参数实验，JSON 无法注册代码。 */
export function labOf(r: Review, ext: Extension[] = []) {
  return ext.find((e) => e.id === r.extension?.id)?.lab
}
/** 查出当前项目注册的业务页。 */
export function extraOf(r: Review, ext: Extension[] = []) {
  return ext.find((e) => e.id === r.extension?.id)?.views ?? []
}
/** 从当前 MR 的原始证据推断可用图表。 */
export function available(r: Review, ext: Extension[] = []) {
  const support = capabilities(r, !!labOf(r, ext))
  return catalog.filter((info) => support.has(info.need))
}
/** 尽量保留当前版本和场景。需要截图或序列的视图先定位到对应材料。 */
export function viewPosition(r: Review, id: string, cursor?: Cursor): Cursor {
  const c = cursor || cursorFor(r)
  const candidate = suitable(r, id, c.scene, c.step)
  const mode: CompareMode | undefined = (
    { C01: 'versions', C03: 'all', C04: 'expected', C09: 'moments', A10: 'versions' } as Record<
      string,
      CompareMode
    >
  )[id]
  const patch: Partial<Cursor> =
    candidate.scene && candidate.scene !== c.scene ? { left: c.left, right: c.right, mode: c.mode } : { ...c }
  if (id !== 'structure') {
    delete patch.map
    delete patch.flow
    delete patch.hop
    delete patch.symbol
    delete patch.edge
  } else if (c.source && r.structure) {
    patch.map = 'classes'
    // 从片段返回时定位到该符号或调用，而不是回到图的起点。
    patch.symbol = r.structure.nodes.find((n) => n.source === c.source || n.beforeSource === c.source)?.id
    if (!patch.symbol) patch.edge = r.structure.links.findIndex((e) => e.source === c.source) + 1 || undefined
  }
  if (id !== 'C02' && id !== 'C05') {
    delete patch.line
    delete patch.file
    delete patch.side
    delete patch.source
  }
  const next = cursorFor(r, { ...patch, ...candidate, view: id, ...(mode ? { mode } : {}) })
  if (id === 'C09' && next.step === next.peer && next.step > 0) next.peer = next.step - 1
  return next
}
