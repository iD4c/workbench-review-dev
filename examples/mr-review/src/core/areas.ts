import type { FileChange } from './diff'
export interface FileBranch {
  label: string
  path: string
  files: FileChange[]
  children: FileBranch[]
  leaf?: FileChange
}
export interface Rectangle {
  file: FileChange
  weight: number
  x: number
  y: number
  w: number
  h: number
}
/** 文件夹只按路径层级归组，不猜模块之间的调用关系。 */
export function fileBranches(files: FileChange[]): FileBranch {
  const root: FileBranch = { label: '全部文件', path: '', files, children: [] }
  for (const f of files) {
    const labels = f.path.split('/').filter(Boolean)
    let cursor = root
    for (const [i, label] of labels.entries()) {
      let child = cursor.children.find((x) => x.label === label)
      if (!child) {
        child = { label, path: [cursor.path, label].filter(Boolean).join('/'), files: [], children: [] }
        cursor.children.push(child)
      }
      child.files.push(f)
      if (i === labels.length - 1) child.leaf = f
      cursor = child
    }
  }
  return root
}
/** 二分矩形，保持面积严格对应选中的修改行数。零权重文件在图外单列。 */
export function treemap(files: FileChange[], weight: (f: FileChange) => number, width = 900, height = 410) {
  const list = files
    .map((file) => ({ file, weight: weight(file) }))
    .filter((x) => x.weight > 0)
    .sort((a, b) => b.weight - a.weight)
  const output: Rectangle[] = []
  /** 在较长边上选取接近一半的切分点，递归计算两个子区。 */
  function split(rows: typeof list, x: number, y: number, w: number, h: number) {
    if (!rows.length) return
    if (rows.length === 1) {
      output.push({ ...rows[0]!, x, y, w, h })
      return
    }
    const total = rows.reduce((n, v) => n + v.weight, 0)
    let n = 1,
      sum = rows[0]!.weight
    while (n < rows.length - 1 && Math.abs(sum + rows[n]!.weight - total / 2) < Math.abs(sum - total / 2)) {
      sum += rows[n]!.weight
      n++
    }
    const fraction = sum / total
    if (w >= h) {
      split(rows.slice(0, n), x, y, w * fraction, h)
      split(rows.slice(n), x + w * fraction, y, w * (1 - fraction), h)
    } else {
      split(rows.slice(0, n), x, y, w, h * fraction)
      split(rows.slice(n), x, y + h * fraction, w, h * (1 - fraction))
    }
  }
  split(list, 0, 0, width, height)
  return output
}
