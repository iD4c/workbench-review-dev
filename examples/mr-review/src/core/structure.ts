import { Graph, layout } from '@dagrejs/dagre'
import type { Point } from '@dagrejs/dagre'
import type { CodeLink, CodeStructure, CodeSymbol, DataFlow } from './types'

export const changeText = { added: '新增', modified: '修改', removed: '移除' }
export interface Box extends Point {
  width: number
  height: number
}
export interface NodeBox extends Box {
  node: CodeSymbol
}
export interface ArrowBox extends Box {
  link: CodeLink
  index: number
  points: Point[]
  caption?: string
}
export interface Diagram {
  width: number
  height: number
  nodes: NodeBox[]
  arrows: ArrowBox[]
}

/** 以汉字和等宽字符估算标签宽度，过长的成员签名在右侧仍能展开阅读。 */
function span(label: string) {
  return [...label].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? 14 : 8), 0)
}
/** 保留类名与字段分栏，多行成员按实有数量展开。 */
function dimensions(node: CodeSymbol, members: boolean) {
  const rows = [node.fields || [], node.methods || []].flatMap((items) => (members ? items : items.slice(0, 1)))
  const width = Math.max(
    182,
    Math.min(294, Math.max(Math.ceil(span(node.name) * 1.09) + 30, ...rows.map((s) => span(s) + 62))),
  )
  const lines = Math.min(3, Math.ceil((span(node.name) * 1.09) / (width - 24)))
  return { width, height: 58 + (lines - 1) * 18 + (rows.length ? rows.length * 18 + 14 : 0) }
}
/** 每次只为当前子图做布局，内部编号不受符号名、特殊字符或同名方法干扰。 */
function arrange(data: CodeStructure, visible: Set<string>, members: boolean, rankdir: 'LR' | 'TB'): Diagram {
  const graph = new Graph({ multigraph: true })
  graph.setGraph({
    rankdir,
    ranksep: rankdir === 'LR' ? 44 : 38,
    nodesep: 24,
    edgesep: 18,
    marginx: 24,
    marginy: 22,
  })
  const ids = new Map(data.nodes.map((n, i) => [n.id, 'v' + i]))
  const nodes = data.nodes.filter((n) => visible.has(n.id))
  const links = data.links.flatMap((link, i) =>
    visible.has(link.from) && visible.has(link.to) ? [{ link, index: i + 1 }] : [],
  )
  for (const n of nodes) graph.setNode(ids.get(n.id)!, dimensions(n, members))
  for (const { link, index } of links)
    graph.setEdge(
      ids.get(link.from)!,
      ids.get(link.to)!,
      { width: Math.min(span(link.label) + 18, 175), height: 23, labelpos: 'c' },
      String(index),
    )
  layout(graph)
  const { width, height } = graph.graph()
  return {
    width,
    height,
    nodes: nodes.map((node) => ({ node, ...graph.node(ids.get(node.id)!) })),
    arrows: links.map(({ link, index }) => ({
      link,
      index,
      ...graph.edge(ids.get(link.from)!, ids.get(link.to)!, String(index)),
    })),
  }
}
/** 在横排与竖排之间选择更适合当前窗口的一种。缩放比例过小时优先允许向下读。 */
export function classDiagram(data: CodeStructure, visible: Set<string>, members: boolean, space: number) {
  const choices = [arrange(data, visible, members, 'TB'), arrange(data, visible, members, 'LR')]
  /** 限制宽图的横向滚动，同时避免大片空白。 */
  function cost(g: Diagram) {
    return Math.max(g.width / space, g.height / 810) + Math.max(0, g.width / space - 1.15) * 1.4
  }
  return choices.sort((a, b) => cost(a) - cost(b))[0]!
}
/** 按首次出现顺序排出参与者，同一对象重复参与时共用一条生命线。 */
export function sequenceDiagram(data: CodeStructure, flow: DataFlow): Diagram {
  const ids = [...new Set(flow.steps.flatMap((step) => [step.from, step.to]))]
  const nodes: NodeBox[] = []
  let x = 43
  for (const id of ids) {
    const node = data.nodes.find((n) => n.id === id)!
    const width = Math.min(186, Math.max(123, span(node.name) + 22))
    nodes.push({ node, width, height: 72, x: x + width / 2, y: 55 })
    x += width + 21
  }
  const width = x + 10,
    height = 120 + flow.steps.length * 72
  const arrows = flow.steps.map((link, i) => {
    const a = nodes[ids.indexOf(link.from)]!.x,
      b = nodes[ids.indexOf(link.to)]!.x
    const y = 146 + i * 72
    // 保留源码名，同时把导读里的动作放在同一条箭头上。
    const caption = flow.stages?.find((s) => s.hop === i + 1)?.label
    const w = Math.min(Math.max(span(link.label), span(caption || '')) + 26, width - 56, 358)
    const mid = Math.max(48 + w / 2, Math.min(width - 8 - w / 2, (a + b) / 2))
    const offset = a === b ? (a < width / 2 ? 47 : -47) : 0
    const points =
      a === b
        ? [
            { x: a, y: y - 9 },
            { x: a + offset, y: y - 9 },
            { x: a + offset, y: y + 8 },
            { x: a, y: y + 8 },
          ]
        : [
            { x: a, y },
            { x: b, y },
          ]
    return {
      link,
      caption,
      index: i + 1,
      points,
      x: mid,
      y: y - (a === b ? 27 : 19) - (caption ? 8 : 0),
      width: w,
      height: caption ? 40 : 24,
    }
  })
  return { width, height, nodes, arrows }
}
/** 查出图中影响当前符号的关系，可在大图里只查看直接上下游。 */
export function neighbours(data: CodeStructure, id: string) {
  return data.links.flatMap((link, i) => (link.from === id || link.to === id ? [{ link, index: i + 1 }] : []))
}
