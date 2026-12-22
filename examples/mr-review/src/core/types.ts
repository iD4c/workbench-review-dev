/** 所有运行结果使用可直接保存的值。数字保留原单位，顺序有意义的列表保留元素先后。 */
export type Value = string | number | boolean | null | Value[] | { [key: string]: Value }
/** 同一场景中的多个版本。before 和 after 默认表示基线与本次提交。 */
export interface Version {
  id: string
  label: string
  sha?: string
  note?: string
}
/** 源代码说明。可用代码片段或从补丁定位，行号从 1 开始。 */
export interface Source {
  id: string
  path: string
  start: number
  end?: number
  note?: string
  version?: string
  code?: string
  focus?: number[]
}
/** 截图中的定位框以原图左上角为原点，四个坐标均为 0 到 1 的比例。 */
export interface Region {
  label: string
  x: number
  y: number
  width: number
  height: number
}
/** 测量记录。缺数据时省略对应版本，显式的 null 属于已观测值。 */
export interface Observation {
  actual?: Record<string, Value>
  before?: Value
  after?: Value
  expected?: Value
  policy?: 'observe' | 'check'
  unit?: string
  measure?: string
  detail?: Record<string, Value>
  images?: Record<string, string>
  regions?: Record<string, Region[]>
  metrics?: Record<string, Record<string, number>>
}
/** 一步对应一次独立取样。多个版本在同一时刻共享一个描述。 */
export interface Step extends Observation {
  id?: string
  label: string
  event?: string
  source?: string
  note?: string
  actor?: string
  target?: string
}
/** 一个场景可以只有一个结果，也可以用 steps 展开一串事件。 */
export interface Scenario extends Observation {
  id?: string
  label: string
  tags?: string[]
  input?: Value
  steps?: Step[]
  note?: string
  source?: string
  event?: string
  renderer?: string
}
/** 保留套件的分母和说明。不同版本可能使用各自的测试文件。 */
export interface Suite {
  label: string
  note?: string
  [version: string]: string | { pass: number; total: number } | undefined
}
/** 一次有实测起止时刻的调用。父子关系显式给出，不靠时间重叠推断。 */
export interface Call {
  id: string
  label: string
  parent?: string
  start: number
  end: number
  track?: string
  input?: Value
  output?: Value
  argument?: Value
}
/** 一份独立的追踪样本，共享同一相对时钟。 */
export interface TraceRun {
  label: string
  calls: Call[]
  scene?: string
  step?: number
  version?: string
}
/** 独立追踪可按场景选取，只将相同单位的区间用于聚合。 */
export interface Trace extends TraceRun {
  unit: string
  note?: string
  runs?: TraceRun[]
}
/** 一条发现可以关联多个实际时刻，并指定打开时的视图和比较版本。 */
export interface FindingAnchor {
  scene: string
  step?: number
  peer?: number
  mode?: CompareMode
  view?: string
  label?: string
  left?: string
  right?: string
}
/** 审阅者归纳的问题可以引用多个实测时刻与源码，不推断合入结论。 */
export interface Finding {
  title: string
  kind?: string
  body?: string
  advice?: string
  anchors?: FindingAnchor[]
  sources?: string[]
}
/** 业务参数交由宿主解释。 */
export interface ExtensionData {
  id: string
  config?: Value
}
/** 来源于两个代码版本的结构关系。没有变更标记的符号用于说明上下游。 */
export type CodeChange = 'added' | 'modified' | 'removed'
export interface CodeSymbol {
  id: string
  name: string
  caption?: string
  kind: string
  role?: string
  fields?: string[]
  methods?: string[]
  change?: CodeChange
  source?: string
  beforeSource?: string
}
/** 类图的方向为依赖方向。数据流的方向为值实际传递的方向。 */
export interface CodeLink {
  from: string
  to: string
  label: string
  source?: string
  change?: CodeChange
  note?: string
}
export interface DataHop extends CodeLink {
  detail?: string
  before?: string
  issue?: boolean
}
export interface DataFlow {
  id: string
  label: string
  question?: string
  summary?: string
  stages?: { label: string; value: string; hop: number }[]
  scene?: string
  step?: number
  /** 在同一 MR 版本里比较两个实测时刻。与 step 同样从 1 开始。 */
  compareFrom?: number
  steps: DataHop[]
}
export interface CodeStructure {
  nodes: CodeSymbol[]
  links: CodeLink[]
  flows: DataFlow[]
}
/** 页面只消费数据，可信代码在编译期注册。id 在一个资料库中唯一。 */
export interface ReviewSpec {
  id?: string
  title: string
  repo?: string
  number?: string | number
  url?: string
  date?: string
  summary?: string
  method?: string
  tags?: string[]
  labels?: Record<string, string[]>
  base?: string
  head?: string
  versions?: Version[]
  sources?: Source[]
  tests?: Suite[]
  patch?: string
  scenarios?: Scenario[]
  cases?: Scenario[]
  media?: Record<string, string>
  notes?: string[]
  trace?: Trace
  structure?: CodeStructure
  views?: string[]
  renderer?: string
  extension?: ExtensionData
  initial?: { case?: string; step?: number; peer?: number; mode?: CompareMode; view?: string }
  findings?: Finding[]
  downloads?: { label: string; filename: string; content: string }[]
}
/** 视图模式和自动检查结论。 */
export type CompareMode = 'versions' | 'moments' | 'all' | 'expected'
export type CheckState = 'pass' | 'fail' | 'unknown' | 'observe'
export type Verdict = 'same' | 'fixed' | 'open' | 'regressed' | 'changed' | 'observe' | 'missing'
/** 编译后的步骤补齐标识、版本结果和显示信息。 */
export interface Frame extends Step {
  id: string
  values: Record<string, Value>
  index: number
}
/** 编译后的场景总有可定位的步骤。 */
export interface Scene extends Scenario {
  id: string
  frames: Frame[]
  tags: string[]
}
/** 编译后的审阅记录。 */
export interface Review extends ReviewSpec {
  id: string
  repo: string
  versions: Version[]
  scenes: Scene[]
  labels: Record<string, string[]>
  tests: Suite[]
  sources: Source[]
  warnings: string[]
}
/** 同一个时刻的两列对照。 */
export interface Point {
  scene: Scene
  frame: Frame
  verdict: Verdict
}
/** 具体的审阅位置，适用于收藏、分享和批注。 */
export interface Cursor {
  review: string
  revision?: string
  scene: string
  step: number
  peer: number
  left: string
  right: string
  metric?: string
  residual?: boolean
  single?: boolean
  tag?: string
  mode: CompareMode
  view: string
  finding?: number
  symbol?: string
  map?: 'classes' | 'sequence' | 'guide'
  edge?: number
  flow?: string
  hop?: number
  result?: Verdict
  source?: string
  file?: string
  line?: number
  side?: 'left' | 'right'
}
/** 只保存在本机的批注，可以单独导出。 */
export interface Annotation {
  id: string
  position: Cursor
  body: string
  kind: string
  updated: string
  done: boolean
  quote?: string
}
/** 标签筛选在同一组内使用或关系、跨组使用且关系。 */
export type Filters = Record<string, string[]>
