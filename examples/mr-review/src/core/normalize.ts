import { readFindings } from './findings'
import { points } from './engine'
import type {
  CodeStructure,
  CodeChange,
  DataHop,
  Call,
  CompareMode,
  Frame,
  Region,
  Trace,
  TraceRun,
  Review,
  ReviewSpec,
  Scene,
  Source,
  Step,
  Suite,
  Value,
  Version,
} from './types'

/** 输入采用普通 JSON 对象，忽略不影响其余记录的无关字段。 */
export function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
/** 从普通字符串或数字得到可读标题。 */
export function text(value: unknown, fallback = '') {
  return typeof value === 'string' && value.trim()
    ? value.trim()
    : typeof value === 'number'
      ? String(value)
      : fallback
}
/** 字符串和字符串列表都可作为标签，不重复计数。 */
export function strings(input: unknown): string[] {
  const source = Array.isArray(input) ? input : [input]
  return [...new Set(source.map((v) => text(v)).filter(Boolean))]
}
/** 生成无需额外声明的短标识。重复名称以序号区分。 */
function unique(name: string, used: Set<string>) {
  let id = name,
    i = 2
  while (used.has(id)) id = name + '-' + i++
  used.add(id)
  return id
}
/** 只允许浏览器主动打开普通的 HTTP(S) 链接。 */
export function external(value: unknown) {
  if (typeof value !== 'string') return undefined
  try {
    const u = new URL(value)
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.toString() : undefined
  } catch {
    return undefined
  }
}
/** 内联图片才会被展示。导入 JSON 不会请求远端资源。 */
export function imageOf(review: Review, id?: string) {
  if (!id || typeof id !== 'string') return undefined
  const raw = review.media?.[id] ?? id
  return typeof raw === 'string' && /^data:image\/(?:png|webp|jpe?g|gif);base64,/i.test(raw) ? raw : undefined
}
/** 两张图片必须属于同一步的两个版本，避免用相邻时刻伪造版本对照。 */
export function hasPair(
  review: Review,
  frame: Frame,
  left = review.versions[0]!.id,
  right = review.versions[1]!.id,
) {
  return !!imageOf(review, frame.images?.[left]) && !!imageOf(review, frame.images?.[right])
}
/** 有实拍时优先展示与结论有关的一对画面。作者指定的位置优先。 */
function visualStart(review: Review) {
  const paired = points(review).filter(({ frame }) => hasPair(review, frame))
  const start =
    paired.find((p) => p.verdict === 'regressed') ??
    paired.find((p) => p.verdict === 'open' || p.verdict === 'changed' || p.verdict === 'fixed') ??
    paired[0]
  return start && { case: start.scene.id, step: start.frame.index + 1 }
}
/** 两版是默认比较对象，其他版本通过同一份声明加入。 */
function normalizeVersions(raw: ReviewSpec, samples: unknown[]) {
  const known = new Set<string>()
  const list: Version[] = []
  if (Array.isArray(raw.versions)) {
    for (const item of raw.versions) {
      const value = record(item) ? item : { id: text(item) }
      const id = text(value.id)
      if (!id || known.has(id)) continue
      const label = text('label' in value ? value.label : undefined, id)
      const version = {
        id,
        label,
        sha: text('sha' in value ? value.sha : undefined),
        note: text('note' in value ? value.note : undefined),
      }
      known.add(id)
      list.push(version)
    }
  }
  const baseline = { id: 'before', label: '改动前', sha: text(raw.base) }
  const proposed = { id: 'after', label: 'MR 版本', sha: text(raw.head) }
  if (!list.length) {
    const inferred = new Set<string>()
    for (const scene of samples)
      if (record(scene)) {
        for (const f of Array.isArray(scene.steps) ? scene.steps : [scene])
          if (record(f)) {
            if ('before' in f || 'after' in f) {
              inferred.add('before')
              inferred.add('after')
            }
            if (record(f.actual)) for (const id of Object.keys(f.actual)) if (id) inferred.add(id)
          }
      }
    if (inferred.size >= 2) {
      if (inferred.has('before') || inferred.has('after')) list.push(baseline, proposed)
      for (const id of inferred) if (!list.some((v) => v.id === id)) list.push({ id, label: id })
    }
  }
  if (list.length < 2) {
    if (!known.has('before')) list.unshift(baseline)
    if (!known.has('after')) list.push(proposed)
  }
  for (const v of list) {
    if (!v.sha && v.id === 'before') v.sha = baseline.sha
    if (!v.sha && v.id === 'after') v.sha = proposed.sha
  }
  return list
}
/** 附加材料允许缺失。单个定位框或读数无效时仍显示同一步的其余记录。 */
function extras(item: Step) {
  const images: Record<string, string> = Object.create(null)
  const regions: Record<string, Region[]> = Object.create(null)
  const metrics: Record<string, Record<string, number>> = Object.create(null)
  if (record(item.images))
    for (const [key, value] of Object.entries(item.images))
      if (typeof value === 'string' && value) images[key] = value
  if (record(item.regions))
    for (const [key, list] of Object.entries(item.regions)) {
      const boxes = (Array.isArray(list) ? list : [list]).filter(record).map((b) => ({
        label: text(b.label),
        x: Number(b.x),
        y: Number(b.y),
        width: Number(b.width),
        height: Number(b.height),
      }))
      const valid = boxes.filter(
        (b) => [b.x, b.y, b.width, b.height].every(Number.isFinite) && b.width > 0 && b.height > 0,
      )
      if (valid.length) regions[key] = valid
    }
  if (record(item.metrics))
    for (const [key, values] of Object.entries(item.metrics))
      if (record(values)) {
        const pairs = Object.entries(values).filter(([, v]) => Number.isFinite(v))
        if (pairs.length) metrics[key] = Object.fromEntries(pairs)
      }
  return {
    ...(Object.keys(images).length ? { images } : {}),
    ...(Object.keys(regions).length ? { regions } : {}),
    ...(Object.keys(metrics).length ? { metrics } : {}),
    ...(record(item.detail) ? { detail: item.detail } : {}),
  }
}
/** 简写的 before/after 与多版本 actual 可在同一条记录内并存。 */
function normalizeStep(item: Step, idx: number, known: Set<string>, scene: Scene, versions: Version[]): Frame {
  const v: Record<string, Value> = Object.create(null)
  if (record(item.actual)) Object.assign(v, item.actual)
  for (const version of versions) {
    if (version.id === 'before' && item.before !== undefined) v.before = item.before
    if (version.id === 'after' && item.after !== undefined) v.after = item.after
  }
  return {
    ...extras(item),
    expected: item.expected,
    actor: text(item.actor) || undefined,
    target: text(item.target) || undefined,
    id: unique(text(item.id, 's' + (idx + 1)), known),
    label: text(item.label, text(item.event, '第 ' + (idx + 1) + ' 步')),
    index: idx,
    values: v,
    event: text(item.event),
    unit: text(item.unit, scene.unit),
    measure: text(item.measure, scene.measure),
    source: text(item.source, scene.source),
    note: text(item.note),
    policy: item.policy === 'observe' || item.policy === 'check' ? item.policy : scene.policy,
  }
}
/** 用库级键区分仓库内的相同编号，支持无编号的本地临时报告。 */
function keyOf(spec: ReviewSpec) {
  const proposed = [text(spec.repo), text(spec.number)].filter(Boolean).join('-')
  return text(spec.id, (proposed || text(spec.title, 'local')).replaceAll(/[^\p{Letter}\p{Number}._-]+/gu, '-'))
}
/** 对追踪只检查渲染需要的时钟区间，报告坏行，其他独立记录继续使用。 */
function traceData(raw: unknown, warnings: string[]): Trace | undefined {
  if (!record(raw)) return undefined
  const runs: TraceRun[] = []
  for (const [i, run] of [raw, ...(Array.isArray(raw.runs) ? raw.runs : [])].entries()) {
    if (!record(run) || !Array.isArray(run.calls)) continue
    const known = new Set<string>()
    const calls: Call[] = []
    for (const [j, c] of run.calls.entries()) {
      if (!record(c) || !Number.isFinite(c.start) || !Number.isFinite(c.end) || Number(c.end) < Number(c.start)) {
        warnings.push('追踪 ' + (i + 1) + ' 第 ' + (j + 1) + ' 条的开始或结束时刻不可用，已跳过此区间。')
        continue
      }
      const id = unique(text(c.id, 'call-' + (j + 1)), known)
      calls.push({
        id,
        label: text(c.label, id),
        parent: text(c.parent) || undefined,
        start: Number(c.start),
        end: Number(c.end),
        track: text(c.track) || undefined,
        input: c.input as Value,
        argument: c.argument as Value,
        output: c.output as Value,
      })
    }
    if (calls.length)
      runs.push({
        label: text(run.label, '追踪 ' + (i + 1)),
        scene: text(run.scene) || undefined,
        step: Number(run.step) || undefined,
        version: text(run.version) || undefined,
        calls,
      })
  }
  return runs.length
    ? { ...runs[0]!, runs: runs.slice(1), unit: text(raw.unit, '相对单位'), note: text(raw.note) }
    : undefined
}
/** 无效的旧定位信息不应阻止查看整份报告。 */
function initialOf(raw: unknown): ReviewSpec['initial'] {
  if (!record(raw)) return undefined
  return {
    case: text(raw.case) || undefined,
    view: text(raw.view) || undefined,
    step: Number(raw.step) || undefined,
    peer: Number(raw.peer) || undefined,
    mode: ['versions', 'moments', 'all', 'expected'].includes(String(raw.mode))
      ? (raw.mode as CompareMode)
      : undefined,
  }
}
/** 结构与场景相互独立。丢失一个节点时只略过涉及它的箭头，其他部分仍能浏览。 */
function readStructure(raw: unknown, warnings: string[]): CodeStructure | undefined {
  if (!record(raw) || !Array.isArray(raw.nodes)) return
  const ids = new Set<string>()
  /** 保留源码中能确认的变更，其余节点用作上下文。 */
  function change(v: unknown): CodeChange | undefined {
    return v === 'added' || v === 'modified' || v === 'removed' ? v : undefined
  }
  const nodes = raw.nodes.filter(record).flatMap((n, i) => {
    const id = text(n.id, text(n.name))
    if (!id || ids.has(id)) {
      warnings.push('类图第 ' + (i + 1) + ' 个节点缺少名称或与已有节点重名，请补充唯一 id。')
      return []
    }
    ids.add(id)
    return [
      {
        id,
        name: text(n.name, id),
        caption: text(n.caption) || undefined,
        kind: text(n.kind, '符号'),
        role: text(n.role),
        fields: strings(n.fields),
        methods: strings(n.methods),
        change: change(n.change),
        source: text(n.source) || undefined,
        beforeSource: text(n.beforeSource) || undefined,
      },
    ]
  })
  if (!nodes.length) return
  /** 静态依赖与值传递共用端点，先后次序只取自对应场景的步骤。 */
  function arrows(list: unknown, where: string, indices?: number[]): DataHop[] {
    if (!Array.isArray(list)) return []
    return list.flatMap((v, i) => {
      if (!record(v)) return []
      const from = text(v.from),
        to = text(v.to)
      if (!ids.has(from) || !ids.has(to)) {
        warnings.push(where + '第 ' + (i + 1) + ' 条关系 ' + from + ' → ' + to + ' 缺少对应节点，请核对节点 id。')
        return []
      }
      indices?.push(i + 1)
      return [
        {
          from,
          to,
          label: text(v.label, '关联'),
          source: text(v.source) || undefined,
          change: change(v.change),
          note: text(v.note) || undefined,
          detail: text(v.detail) || undefined,
          before: text(v.before) || undefined,
          issue: v.issue === true || undefined,
        },
      ]
    })
  }
  const paths = new Set<string>()
  const flows = Array.isArray(raw.flows)
    ? raw.flows.filter(record).flatMap((p, i) => {
        const label = text(p.label, '路径 ' + (i + 1))
        // 避免缺失的前序步骤把讲解指到下一条正常关系。
        const indices: number[] = []
        const steps = arrows(p.steps, '数据流「' + label + '」', indices)
        if (!steps.length) return []
        const stages = Array.isArray(p.stages)
          ? p.stages.filter(record).flatMap((s, i) => {
              const original = Number(s.hop ?? i + 1)
              const hop = indices.indexOf(original) + 1
              const t = steps[hop - 1]
              if (!t) {
                warnings.push(
                  '数据流「' + label + '」第 ' + (i + 1) + ' 个讲解位置找不到第 ' + original + ' 步，请核对 hop。',
                )
                return []
              }
              return [{ label: text(s.label, t.label), value: text(s.value), hop }]
            })
          : []
        return [
          {
            id: unique(text(p.id, 'path-' + (i + 1)), paths),
            label,
            question: text(p.question) || undefined,
            summary: text(p.summary) || undefined,
            stages,
            scene: text(p.scene) || undefined,
            step: Number(p.step) || 1,
            compareFrom: Number(p.compareFrom) || undefined,
            steps,
          },
        ]
      })
    : []
  return { nodes, links: arrows(raw.links, '类图'), flows }
}
/** 接受带场景的审阅、只有补丁的初稿和直接的结果列表。问题精确定位到场景和步骤。 */
export function normalizeReview(input: unknown): Review {
  const obj = Array.isArray(input) ? { title: '导入的结果', scenarios: input } : input
  if (!record(obj)) throw Error('需要一份审阅对象或场景列表。')
  const spec = obj as unknown as ReviewSpec
  const warnings: string[] = []
  const used = new Set<string>()
  const scenes: Scene[] = []
  const raw = spec.scenarios ?? spec.cases
  const samples: unknown[] = Array.isArray(raw)
    ? raw
    : record(raw)
      ? Object.entries(raw).map(([label, value]) =>
          record(value) ? { label, ...value } : { label, after: value },
        )
      : []
  const versions = normalizeVersions(spec, samples)
  const structure = readStructure(spec.structure, warnings)
  if (
    !structure &&
    !samples.length &&
    !spec.patch &&
    !spec.sources?.length &&
    !spec.tests?.length &&
    !spec.trace?.calls?.length
  )
    throw Error('没有找到可展示的场景、测试或代码。提供 scenarios、tests 或 patch 即可开始。')
  for (const [i, line] of samples.entries()) {
    if (!record(line)) {
      warnings.push('场景 ' + (i + 1) + ' 缺少对象，已跳过。')
      continue
    }
    const id = unique(text(line.id, 'case-' + (i + 1)), used)
    const label = text(line.label, text(line.title, text(line.name, id)))
    const scene: Scene = {
      id,
      label,
      tags: strings(line.tags),
      frames: [],
      input: line.input as Value | undefined,
      note: text(line.note),
      source: text(line.source),
      renderer: text(line.renderer),
      unit: text(line.unit),
      measure: text(line.measure),
      policy: line.policy === 'observe' ? 'observe' : undefined,
    }
    const steps =
      Array.isArray(line.steps) && line.steps.length
        ? line.steps
        : [{ ...line, label: text(line.event, '检查结果'), note: '' }]
    const group = new Set<string>()
    for (const [j, item] of steps.entries()) {
      if (!record(item)) {
        warnings.push(label + ' 的第 ' + (j + 1) + ' 步缺少对象，已跳过。')
        continue
      }
      const f = normalizeStep(item as unknown as Step, scene.frames.length, group, scene, versions)
      if (!Object.keys(f.values).length)
        warnings.push(label + ' 的第 ' + (j + 1) + ' 步未给出版本结果。可填 before、after 或 actual。')
      scene.frames.push(f)
    }
    if (scene.frames.length) scenes.push(scene)
  }
  const groups: Record<string, string[]> = Object.create(null)
  if (record(spec.labels))
    for (const [k, v] of Object.entries(spec.labels)) if (strings(v).length) groups[k] = strings(v)
  if (spec.tags) groups.主题 = strings([...(groups.主题 || []), ...strings(spec.tags)])
  const sourceIds = new Set<string>()
  const sources: Source[] = Array.isArray(spec.sources)
    ? spec.sources.filter(record).map((s, index) => ({
        id: unique(text(s.id, 'source-' + (index + 1)), sourceIds),
        path: text(s.path, '代码片段'),
        start: Number(s.start) || 1,
        end: Number(s.end) || undefined,
        note: text(s.note),
        version: text(s.version),
        code: typeof s.code === 'string' ? s.code : undefined,
        focus: Array.isArray(s.focus) ? s.focus.map(Number) : [],
      }))
    : []
  const tests: Suite[] = Array.isArray(spec.tests)
    ? spec.tests
        .filter(record)
        .map((t) => ({ ...t, label: text(t.label, '测试集'), note: text(t.note) || undefined }))
    : []
  const hasShots = scenes.some((c) => c.frames.some((s) => s.images && Object.keys(s.images).length))
  const inferred = [
    ...(structure ? ['类图'] : []),
    ...(structure?.flows.length ? ['数据流'] : []),
    ...(hasShots ? ['截图'] : []),
    ...(scenes.some((c) => c.frames.length > 1) ? ['事件序列'] : []),
    ...(tests.length ? ['测试'] : []),
    ...(spec.patch ? ['补丁'] : []),
  ]
  if (inferred.length) groups.证据 = strings([...(groups.证据 || []), ...inferred])
  const title = text(spec.title, text(spec.id, '本地审阅'))
  const review: Review = {
    id: keyOf(spec),
    title,
    repo: text(spec.repo, '本地项目'),
    number: text(spec.number) || undefined,
    url: external(spec.url),
    date: text(spec.date),
    summary: text(spec.summary),
    method: text(spec.method),
    labels: groups,
    base: text(spec.base),
    head: text(spec.head),
    versions,
    scenes,
    sources,
    tests,
    warnings,
    findings: readFindings(spec.findings, scenes, sources, warnings),
    media: record(spec.media) ? spec.media : {},
    patch: typeof spec.patch === 'string' ? spec.patch : '',
    notes: strings(spec.notes),
    views: strings(spec.views),
    initial: initialOf(spec.initial),
    renderer: text(spec.renderer),
    extension:
      record(spec.extension) && text(spec.extension.id)
        ? { id: text(spec.extension.id), config: spec.extension.config }
        : undefined,
    downloads: Array.isArray(spec.downloads)
      ? spec.downloads.filter(
          (i) =>
            record(i) &&
            typeof i.content === 'string' &&
            typeof i.filename === 'string' &&
            typeof i.label === 'string',
        )
      : [],
    trace: traceData(spec.trace, warnings),
    structure,
  }
  if (hasShots && !review.initial) review.initial = visualStart(review)
  return review
}
/** 一次载入多份记录，局部错误不会使其他报告无法打开。 */
export function loadReviews(data: unknown) {
  const inputs =
    record(data) && Array.isArray(data.reviews)
      ? data.reviews
      : Array.isArray(data) &&
          (!data.length ||
            data.some(
              (v) =>
                record(v) &&
                ['scenarios', 'cases', 'patch', 'sources', 'tests', 'trace', 'structure'].some((k) => k in v),
            ))
        ? data
        : [data]
  const reviews: Review[] = []
  const errors: string[] = []
  const keys = new Set<string>()
  for (const [i, item] of inputs.entries()) {
    try {
      const review = normalizeReview(item)
      review.id = unique(review.id, keys)
      reviews.push(review)
    } catch (e) {
      errors.push('第 ' + (i + 1) + ' 份记录 · ' + (e as Error).message)
    }
  }
  return { reviews, errors }
}
/** 输出数据包只含 JSON，不带运行器和 React 代码。 */
export function toSpec(r: Review): ReviewSpec {
  const { warnings: _w, scenes, ...spec } = r
  const scenarios = scenes.map((s) => {
    const { frames, ...meta } = s
    return {
      ...meta,
      steps: frames.map(({ values, index: _index, before: _a, after: _b, ...step }) => ({
        ...step,
        actual: values,
      })),
    }
  })
  return { ...spec, scenarios }
}
