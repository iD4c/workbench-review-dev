import { imageOf } from './normalize'
import { finite, measureOf } from './statistics'
import type { Frame, Review, Scene } from './types'

export const families = ['流程与执行', '数据与关系', '对照与验证', '分布与异常', '实际效果与实验'] as const
type Capability =
  | 'cases'
  | 'sequence'
  | 'trace'
  | 'messages'
  | 'patch'
  | 'image'
  | 'source'
  | 'lists'
  | 'numeric'
  | 'many'
  | 'lab'
  | 'history'
  | 'trend'
  | 'tags'
  | 'lineage'
  | 'operations'
/** 每个视图先声明需要的证据。缺少数据时只推荐真正能够使用的视图。 */
export interface ViewInfo {
  id: string
  name: string
  family: string
  need: Capability
  question: string
}
const entries: [string, Capability, string][][] = [
  [
    ['流程图', 'sequence', '一次操作经过哪些步骤，哪一步的结果发生了变化？'],
    ['有向无环图', 'cases', '哪些记录共同支撑了当前结论？'],
    ['调用树', 'trace', '一次计算里，字段读取和运算分别在哪里发生？'],
    ['时序图', 'messages', '相同事件是从谁传到谁的？'],
    ['泳道图', 'messages', '把发起和接收事件的角色分开，会看到哪些交接？'],
    ['时间轴', 'sequence', '哪一次事件之后才第一次出现差异？'],
    ['时间瀑布图', 'trace', '不同区间从哪里开始，持续多久？'],
    ['火焰图', 'trace', '哪一层占据了这次测量的大部分时间？'],
    ['状态机图', 'sequence', '这批实际记录里出现过哪些状态转换？'],
    ['事件回放', 'sequence', '两个版本收到同一条事件时各自显示了什么？'],
  ],
  [
    ['层级树', 'patch', '改动涉及哪些文件夹与文件？'],
    ['关系图', 'tags', '哪些不同场景被同一个标签关联？'],
    ['数据流图', 'cases', '输入如何对应各版的输出与判断？'],
    ['数据血缘图', 'lineage', '从实测结果可以回查到什么代码？'],
    ['桑基图', 'cases', '原本通过的检查，在新版里去向如何？'],
    ['漏斗图', 'cases', '有多少时刻同时有两版记录、明确预期且实际符合？'],
    ['树状矩形图', 'patch', '哪个文件贡献了最多的增删行？'],
    ['空间映射图', 'image', '同一条目在截图上的位置改变了多少？'],
    ['属性检查器', 'cases', '这个时刻采集到了哪些原始字段？'],
    ['矩阵', 'cases', '从两个以上版本查看各场景最容易缺哪一步？'],
  ],
  [
    ['并排对照', 'cases', '相同输入在两个快照里的结果有什么区别？'],
    ['差异视图', 'patch', '补丁究竟改了哪几行？'],
    ['多版本并列', 'many', '后续修正或参考快照能解决同一个问题吗？'],
    ['预期与实际对照', 'cases', '同一个时刻，偏离预期的具体字段有哪些？'],
    ['源内容标注', 'source', '哪个源码区间解释了目前观察到的现象？'],
    ['映射视图', 'lists', '哪些元素被移动，哪些内容新增或消失？'],
    ['覆盖矩阵', 'cases', '每个测试场景的哪些步骤出现不同？'],
    ['决策表', 'cases', '哪些输入条件组合会改变结果？'],
    ['状态快照对照', 'sequence', '同一版本在两次事件之间发生了什么？'],
  ],
  [
    ['趋势曲线', 'trend', '同一指标在两个版本中怎样变化？'],
    ['直方图', 'numeric', '读数集中在哪些数值范围？'],
    ['散点图', 'numeric', '同一次测量在两个版本上接近吗？'],
    ['箱线图', 'numeric', '两个版本的中位数和离散程度相差多少？'],
    ['热力图', 'cases', '采样的偏差集中在哪里？'],
    ['排序列表', 'cases', '哪些场景的可判定时刻中偏差最多？'],
    ['异常审阅队列', 'cases', '有哪些值得检查的时刻尚未看过？'],
    ['聚类视图', 'cases', '哪些场景拥有相同的版本表现？'],
  ],
  [
    ['实时预览', 'lab', '改动输入后，不同版本实际算出什么？'],
    ['叠层标注', 'image', '只看原图和叠加定位框分别能看出什么？'],
    ['分步执行', 'operations', '逐步检查每个单位操作的输入与中间结果。'],
    ['参数实验台', 'lab', '一次只调一个参数，定位第一次出现差异的输入。'],
    ['沙盒', 'lab', '给本地版本提供自选输入，再次执行真实函数。'],
    ['分支实验', 'lab', '两种表示相同意图的输入，会得到同一结果吗？'],
    ['历史回溯', 'history', '沿版本顺序检查同一结果发生变化的位置。'],
    ['多轨道视图', 'trace', '将读取、执行和返回放在同一时间坐标里。'],
  ],
]
export const catalog: ViewInfo[] = entries.flatMap((arr, g) =>
  arr.map(([name, need, question], i) => ({
    id: String.fromCharCode(65 + g) + String(i + 1).padStart(2, '0'),
    name,
    need,
    question,
    family: families[g]!,
  })),
)
export const byView = new Map(catalog.map((v) => [v.id, v]))
/** 只有多个时刻都采集到同一指标时，折线才有意义。 */
export function numberKeys(f: Frame) {
  const ids = new Set<string>()
  if (Object.values(f.values).some(finite)) ids.add(measureOf(f).id)
  for (const group of Object.values(f.metrics || {}))
    for (const [key, x] of Object.entries(group)) if (finite(x)) ids.add(JSON.stringify(['metric', key]))
  return [...ids]
}
/** 在某一场景内查找重复测量的指标。 */
export function trendKeys(s: Scene) {
  const seen = new Set<string>(),
    repeat = new Set<string>()
  for (const f of s.frames)
    for (const key of numberKeys(f)) {
      if (seen.has(key)) repeat.add(key)
      seen.add(key)
    }
  return repeat
}
/** 图表必须具备相应的材料。预期、无媒体的结果以及单一取样都有独立入口。 */
export function capabilities(r: Review, lab = false) {
  const caps = new Set<Capability>()
  if (r.patch) caps.add('patch')
  if (r.sources.length) caps.add('source')
  if (r.trace?.calls.length) {
    caps.add('trace')
    if (
      [r.trace, ...(r.trace.runs || [])].some((run) =>
        run.calls.some((c) => c.input !== undefined && c.output !== undefined),
      )
    )
      caps.add('operations')
  }
  if (!r.scenes.length) return caps
  caps.add('cases')
  if (lab) caps.add('lab')
  if (r.versions.length > 2) {
    caps.add('many')
    caps.add('history')
  }
  for (const c of r.scenes) {
    if (c.tags.length) caps.add('tags')
    if (c.frames.length > 1) caps.add('sequence')
    if (trendKeys(c).size) caps.add('trend')
    for (const f of c.frames) {
      if (r.sources.some((s) => s.id === f.source)) caps.add('lineage')
      if (f.actor && f.target) caps.add('messages')
      if (Object.values(f.images || {}).some((img) => imageOf(r, img))) caps.add('image')
      if (Object.values(f.values).filter(Array.isArray).length >= 2) caps.add('lists')
      if (numberKeys(f).length) caps.add('numeric')
    }
  }
  return caps
}
/** 选择最贴近当前上下文且有数据的一帧，避免空白视图。 */
export function suitable(r: Review, id: string, scene?: string, step?: number) {
  const need = byView.get(id)?.need
  const ordered = [...r.scenes].sort((a, b) => Number(b.id === scene) - Number(a.id === scene))
  for (const s of ordered) {
    const keys = need === 'trend' ? trendKeys(s) : undefined
    /** 先判断当前位置是否已有可用材料。 */
    const match = (i: number) => {
      const f = s.frames[i]!
      switch (need) {
        case 'sequence':
          return s.frames.length > 1
        case 'lists':
          return Object.values(f.values).filter(Array.isArray).length >= 2
        case 'image':
          return Object.values(f.images ?? {}).some((img) => imageOf(r, img))
        case 'messages':
          return !!(f.actor && f.target)
        case 'numeric':
          return numberKeys(f).length > 0
        case 'trend':
          return numberKeys(f).some((key) => keys?.has(key))
        case 'lineage':
          return r.sources.some((x) => x.id === f.source)
        default:
          return true
      }
    }
    const i =
      s.id === scene && step != null && s.frames[step] && match(step)
        ? step
        : s.frames.findIndex((_, n) => match(n))
    if (i >= 0) return { scene: s.id, step: i }
  }
  return {}
}
