import type { Filters, Finding, Review } from './types'
import { facets } from './engine'

/** 选择发现分类时只保留该类结论。其他维度匹配整条 MR。 */
export function acceptsFinding(finding: Finding, filters: Filters) {
  const kinds = filters['发现']
  return !kinds?.length || kinds.includes(finding.kind || '记录')
}

/** 同一标签只收录每条 MR 一次，标签名称可相同，所属组不同则分别统计。 */
export function indexLabels(reports: Review[], personal: Record<string, string[]> = {}) {
  const index = new Map<string, Map<string, Review[]>>()
  for (const r of reports) {
    for (const [name, tags] of Object.entries(facets(r, personal[r.id]))) {
      const group = index.get(name) || new Map<string, Review[]>()
      for (const tag of new Set(tags)) {
        const list = group.get(tag) || []
        list.push(r)
        group.set(tag, list)
      }
      if (group.size) index.set(name, group)
    }
  }
  return index
}
/** 统一优先显示项目描述，再展示自动生成的分类和本地标签。 */
export function labelGroups(reports: Review[], personal: Record<string, string[]> = {}) {
  const grouped = indexLabels(reports, personal)
  const derived = ['证据', '发现', '状态', '仓库', '我的标签']
  const custom = [...grouped.keys()].filter((x) => !derived.includes(x))
  const keys = [...custom, ...derived.filter((k) => grouped.has(k))]
  return keys.map((group) => ({
    group,
    rows: [...grouped.get(group)!]
      .map(([tag, items]) => ({ tag, items }))
      .sort((a, b) => b.items.length - a.items.length),
  }))
}
