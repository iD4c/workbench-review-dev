import { points } from './engine'
import type { Frame, Point, Review } from './types'
export interface NumericReading extends Point {
  a?: number
  b?: number
  target?: number
}
export interface Metric {
  id: string
  name: string
  unit: string
  direct: boolean
  key?: string
}
/** 结果值有单位时按同一单位归组。没有单位时只比较明确同名的读数。 */
export function measureOf(f: Frame): Metric {
  const unit = f.unit || ''
  const name = f.measure || (!unit ? f.label : '实测值')
  return { id: JSON.stringify(['value', name, unit]), name, unit, direct: true }
}
/** 提取主读数与附加指标。截图位置和毫秒等不同口径不会混入同一分布。 */
export function metricsOf(r: Review) {
  const all = new Map<string, Metric>()
  for (const { frame: f } of points(r)) {
    if (Object.values(f.values).some(finite)) {
      const m = measureOf(f)
      all.set(m.id, m)
    }
    for (const group of Object.values(f.metrics || {}))
      for (const [key, x] of Object.entries(group)) {
        if (!finite(x)) continue
        const id = JSON.stringify(['metric', key])
        all.set(id, { id, key, name: key, unit: '', direct: false })
      }
  }
  return [...all.values()]
}
/** 不把文本、空值和缺失项转成零。 */
export function finite(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n)
}
/** 从两列中提取单个指标，保留没有数字的步骤，使折线在缺口处断开。 */
export function readMeasure(p: Point, m: Metric, left: string, right: string, residual = false): NumericReading {
  const f = p.frame,
    applies = m.direct && measureOf(f).id === m.id
  const expected = applies && f.policy !== 'observe' && finite(f.expected) ? f.expected : undefined
  /** 只在预期为精确数值时，允许以差值代替原始读数。 */
  function read(id: string) {
    const x = m.key ? f.metrics?.[id]?.[m.key] : applies ? f.values[id] : undefined
    return !finite(x) ? undefined : !residual ? x : expected !== undefined ? x - expected : undefined
  }
  return { ...p, a: read(left), b: read(right), target: residual && expected !== undefined ? 0 : expected }
}
/** 返回当前样本的分位数，采用相邻两点线性插值。 */
export function quantile(sorted: number[], fraction: number) {
  const pos = (sorted.length - 1) * fraction,
    left = Math.floor(pos)
  return sorted[left]! + (sorted[Math.min(sorted.length - 1, left + 1)]! - sorted[left]!) * (pos - left)
}
/** Tukey 箱线统计。须端是落在 1.5 倍四分位距以内的最远样本值。 */
export function describe(numbers: number[]) {
  if (!numbers.length) return undefined
  const sorted = [...numbers].sort((a, b) => a - b)
  const q1 = quantile(sorted, 0.25),
    median = quantile(sorted, 0.5),
    q3 = quantile(sorted, 0.75)
  const iqr = q3 - q1,
    low = q1 - 1.5 * iqr,
    high = q3 + 1.5 * iqr
  const inside = sorted.filter((x) => x >= low && x <= high)
  const whiskers = [inside[0]!, inside.at(-1)!]
  const outliers = sorted.filter((x) => x < low || x > high)
  return { q1, median, q3, iqr, lo: whiskers[0]!, hi: whiskers[1]!, outliers, count: sorted.length }
}
/** 生成等宽箱。最右箱包含最大值，每个读数只进入一个箱。 */
export function histogram(rows: NumericReading[], count: number) {
  const all = rows.flatMap((r) => [r.a, r.b].filter(finite))
  const min = Math.min(...all),
    max = Math.max(...all)
  if (!all.length) return []
  const n = max === min ? 1 : count
  const step = (max - min) / n
  const bins = Array.from({ length: n }, (_, i) => ({
    lo: min + i * step,
    hi: i === n - 1 ? max : min + (i + 1) * step,
    a: [] as NumericReading[],
    b: [] as NumericReading[],
  }))
  for (const row of rows)
    for (const key of ['a', 'b'] as const) {
      const v = row[key]
      if (v !== undefined) bins[step ? Math.min(n - 1, Math.floor((v - min) / step)) : 0]![key].push(row)
    }
  return bins
}
/** 给 y 轴或散点图两轴选取同一组刻度，保留零点。 */
export function extent(values: number[], count = 5) {
  const min = Math.min(0, ...values),
    max = Math.max(0, ...values)
  const raw = (max - min || 1) / count
  const unit = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find((v) => v * unit >= raw) ?? 10) * unit
  const low = Math.floor(min / step) * step
  const upper = Math.ceil(max / step) * step
  const high = upper === low ? low + step : upper
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step)
  return { low, high, ticks }
}
