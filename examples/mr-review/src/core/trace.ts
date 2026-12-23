import type { Call, TraceRun } from './types'

/** 每个调用加上可按真实父链对齐的路径。父链缺失或有循环时在记录内终止。 */
export function callTree(calls: Call[]) {
  const index = new Map(calls.map((c) => [c.id, c]))
  const list = calls.map((call) => {
    const branch: Call[] = [call],
      seen = new Set([call.id])
    let parent = call.parent
    while (parent && index.has(parent) && !seen.has(parent)) {
      seen.add(parent)
      const node = index.get(parent)!
      branch.unshift(node)
      parent = node.parent
    }
    const children = calls.filter((c) => c.parent === call.id && c.id !== call.id)
    const depth = branch.length - 1
    return { ...call, branch, depth, children, duration: call.end - call.start }
  })
  return list
}
export interface FlameNode {
  name: string
  id: string
  duration: number
  count: number
  depth: number
  offset: number
  children: FlameNode[]
  path: string[]
}
/** 合并同一路径的包含时间。不重复计算父区间，也不把宽度解释成墙钟顺序。 */
export function aggregateStacks(runs: TraceRun[]) {
  const roots: FlameNode[] = [],
    flat: FlameNode[] = []
  for (const run of runs) {
    const tree = callTree(run.calls)
    for (const call of tree) {
      let siblings = roots
      const labels: string[] = []
      for (const ancestor of call.branch) {
        labels.push(ancestor.label)
        let cursor = siblings.find((x) => x.name === ancestor.label)
        if (!cursor) {
          cursor = {
            name: ancestor.label,
            id: JSON.stringify(labels),
            duration: 0,
            count: 0,
            depth: labels.length - 1,
            offset: 0,
            children: [],
            path: [...labels],
          }
          siblings.push(cursor)
          flat.push(cursor)
        }
        if (ancestor.id === call.id) {
          cursor.duration += call.duration
          cursor.count++
        }
        siblings = cursor.children
      }
    }
  }
  /** 对同层的栈按占用区间排序，检查是否存在不能按包含时间相加的交叠。 */
  let overlap = false
  /** 按调用深度排放区间，同层函数按实际耗时依次占宽。 */
  function place(nodes: FlameNode[], offset: number): number {
    let cursor = offset
    for (const item of nodes.sort((a, b) => b.duration - a.duration)) {
      item.offset = cursor
      if (place(item.children, cursor) > item.duration + 1e-6) overlap = true
      cursor += item.duration
    }
    return cursor - offset
  }
  const total = place(roots, 0)
  return { flat, total, overlap, depth: flat.reduce((n, x) => Math.max(n, x.depth), 0) }
}
/** 把同一轨道的并发区间分行，避免后一条盖住更短的区间。 */
export function packTracks(calls: Call[]) {
  const groups = new Map<string, Call[][]>()
  for (const call of [...calls].sort((a, b) => a.start - b.start)) {
    const track = call.track || '调用'
    const lines = groups.get(track) ?? []
    const line = lines.find((r) => r.at(-1)!.end <= call.start)
    if (line) line.push(call)
    else lines.push([call])
    groups.set(track, lines)
  }
  return [...groups].flatMap(([track, lines]) =>
    lines.map((calls, i) => ({ name: track + (lines.length > 1 ? ' ' + (i + 1) : ''), calls })),
  )
}
