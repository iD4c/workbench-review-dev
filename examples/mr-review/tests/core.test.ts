import test from 'node:test'
import assert from 'node:assert/strict'
import {
  accepts,
  available,
  capabilities,
  check,
  counts,
  cursorFor,
  diffStat,
  facets,
  fragment,
  loadReviews,
  move,
  normalizeReview,
  parsePatch,
  parseRoute,
  points,
  reportCsv,
  reportMarkdown,
  sideBySide,
  toSpec,
  verdict,
  viewPosition,
  writeNotes,
} from '../src'
import type { Annotation, Frame } from '../src/core/types'
import type { NumericReading } from '../src/core/statistics'
import { describe, extent, histogram, metricsOf, readMeasure } from '../src/core/statistics'
import {
  directional,
  equal,
  firstDifference,
  locateSource,
  pointKey,
  sameRevision,
  toggleFilter,
} from '../src/core/engine'
import { pendingRows } from '../src/ui/shell'
import { indexLabels } from '../src/core/labels'
import { aggregateStacks, callTree, packTracks } from '../src/core/trace'
import { pairLists } from '../src/views/mapping'
import { treemap } from '../src/core/areas'
import { external } from '../src/core/normalize'
import { flows } from '../src/views/relations'

test('单份界面报告优先显示有双版截图的变动，深链接、列表及明确初始位置仍生效', () => {
  const png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const images = { before: 'old', after: 'new' }
  const input = {
    id: 'panel',
    media: { old: png, new: png },
    scenarios: [
      { id: 'first', label: '初始', before: 0, after: 1, images: { before: 'old' } },
      {
        id: 'menu',
        label: '展开',
        steps: [
          { label: '加载', before: 0, after: 0, images },
          { label: '选中', before: 1, after: 2, images },
        ],
      },
    ],
  }
  const one = normalizeReview(input)
  const start = parseRoute('', [one])
  assert.equal(start.position?.scene, 'menu')
  assert.equal(start.position?.step, 1)
  assert.equal(start.position?.view, 'compare')
  assert.equal(parseRoute('#/reviews', [one]).page, 'reviews')
  assert.equal(parseRoute('#/r/panel/compare/first/1', [one]).position?.scene, 'first')
  assert.equal(parseRoute('', [one, normalizeReview({ ...input, id: 'two' })]).page, 'reviews')
  assert.equal(parseRoute('', [normalizeReview({ ...input, media: { old: png } })]).page, 'reviews')
  assert.equal(
    parseRoute('', [normalizeReview({ ...input, initial: { case: 'menu', step: 1 } })]).position?.step,
    0,
  )
})

/** 以简写场景构造一个独立观测。 */
function frame(input: unknown): Frame {
  return normalizeReview([input]).scenes[0]!.frames[0]!
}
const small = normalizeReview({
  id: 'local/测试#124',
  title: '小样本',
  repo: 'a/b',
  number: '124',
  labels: { 领域: ['对话', '资料'], 验证方式: '组件测试' },
  scenarios: [
    {
      id: 'stream',
      label: '一次流式返回',
      tags: '长文',
      input: '开始',
      steps: [
        { label: '开始', before: null, after: null, expected: null },
        { label: '中途', before: 0, after: 4, expected: 4 },
        { label: '完成', before: 7, after: 9, expected: 7 },
        { label: '历史', before: 2, after: 2, expected: 0 },
        { label: '额外', before: 3, after: 3 },
        { label: '后续', before: 2, after: 1 },
        { label: '缺图', before: false, expected: false },
      ],
    },
    { id: 'one', label: '一次性', expected: 0, after: 0, before: 0 },
  ],
})

test('同一时刻只得到一个判断，保留实际空值、零、布尔值与未采到数据的区别', () => {
  const all = points(small)
  assert.deepEqual(
    all.map((x) => x.verdict),
    ['same', 'fixed', 'regressed', 'open', 'observe', 'changed', 'missing', 'same'],
  )
  assert.equal(check(all[0]!.frame, 'after'), 'pass')
  assert.equal(check(all[6]!.frame, 'after'), 'unknown')
  assert.equal(verdict(frame({ before: '', after: 0, expected: 0, policy: 'observe' })), 'changed')
  assert.equal(verdict(frame({ before: false, after: false, expected: false })), 'same')
  assert.equal(
    Object.values(counts(all)).reduce((n, t) => n + t),
    8,
  )
})
test('对象按键比较，列表按原序比较，重复的元素按出现次序配对', () => {
  assert.ok(equal({ a: 1, b: [true, null] }, { b: [true, null], a: 1 }))
  assert.ok(!equal({ a: 1 }, { a: 1, b: null }))
  assert.ok(!equal(['a', 'b'], ['b', 'a']))
  assert.deepEqual(pairLists(['b', 'x', 'b', 'c'], ['b', 'b', 'x', 'z']), { matches: [0, 2, 1, -1], added: [3] })
  assert.deepEqual(firstDifference(['第一行', '甲'], ['第一行', '乙']), ['第 2 项 · 甲', '第 2 项 · 乙'])
  assert.deepEqual(firstDifference({ a: 'a', b: 0 }, { a: 'a', b: 2 }), ['b · 0', 'b · 2'])
})
test('导入可同时提供多个报告、步骤简写、无标题结果列表和字典', () => {
  assert.deepEqual(loadReviews([]), { reviews: [], errors: [] })
  assert.equal(
    loadReviews([
      { before: 1, after: 3 },
      { before: 2, after: 2 },
    ]).reviews.length,
    1,
  )
  const r = loadReviews({
    reviews: [
      { title: '初稿', patch: 'diff --git a/a b/a' },
      {},
      null,
      { title: '初稿', tests: [{ label: '单测' }] },
    ],
  })
  assert.equal(r.reviews.length, 2)
  assert.equal(new Set(r.reviews.map((x) => x.id)).size, 2)
  assert.equal(r.errors.length, 2)
  const dict = normalizeReview({ cases: { 切换后: { before: [1], after: [2] }, 短文: '返回' } })
  assert.equal(dict.scenes.length, 2)
  assert.deepEqual(dict.scenes[1]!.frames[0]!.values.after, '返回')
  assert.equal(normalizeReview([{ actual: { dev: 2, stage: 7 } }]).versions[0]!.id, 'dev')
})
test('局部错误有明确位置，其他结果和可用视图不受影响', () => {
  const r = normalizeReview({
    scenarios: [
      null,
      {
        label: '切换',
        steps: [
          false,
          { label: '无记录' },
          { before: 1, after: 2, actor: {}, regions: { before: [null] }, metrics: { after: null } },
        ],
      },
    ],
    trace: {
      calls: [
        { id: 'bad', end: 1 },
        { id: 'ok', label: '完成', start: 2, end: 3 },
      ],
    },
  })
  assert.equal(r.scenes.length, 1)
  assert.equal(points(r).length, 2)
  assert.ok(r.warnings.some((m) => m.includes('切换 的第 1 步')))
  assert.ok(r.warnings.some((m) => m.includes('追踪 1 第 1 条')))
  assert.equal(r.trace?.calls.length, 1)
  assert.ok(!capabilities(r).has('messages'))
  assert.ok(!capabilities(r).has('operations'))
  assert.ok(!capabilities(r).has('trend'))
  assert.equal(external('javascript:alert(1)'), undefined)
  assert.equal(external('https://sample:user@example.org'), undefined)
  assert.equal(external('https://example.org/a'), 'https://example.org/a')
})
test('数字图不把无记录当成零，或把不同测量项目混在一起', () => {
  const r = normalizeReview({
    cases: [
      {
        label: '计时',
        unit: 'ms',
        steps: [
          { label: '开始', before: 0, after: 0 },
          { label: '结束', before: '—', after: 25, expected: 20 },
        ],
      },
      { label: '距离', unit: 'px', before: 14, after: 10 },
    ],
  })
  const rows = points(r)
  const ms = metricsOf(r).find((x) => x.unit === 'ms')!
  assert.ok(capabilities(r).has('trend'))
  assert.equal(readMeasure(rows[0]!, ms, 'before', 'after').a, 0)
  assert.equal(readMeasure(rows[1]!, ms, 'before', 'after').a, undefined)
  assert.equal(readMeasure(rows[1]!, ms, 'before', 'after', true).b, 5)
  assert.equal(readMeasure(rows[2]!, ms, 'before', 'after').b, undefined)
  assert.ok(!capabilities(normalizeReview([{ before: 2, after: 3 }])).has('trend'))
})
test('分布端点、负数、零宽和箱线统计保留精确分母', () => {
  const rows = [0, 1, 2, 3, 4].map((n): NumericReading => ({ ...points(small)[n]!, a: n, b: -n }))
  const bars = histogram(rows, 4)
  assert.deepEqual(
    bars.map((b) => b.a.length),
    [0, 0, 2, 3],
  )
  assert.deepEqual(
    bars.map((b) => b.b.length),
    [2, 2, 1, 0],
  )
  assert.equal(histogram([{ ...rows[0]!, a: 7, b: 7 }], 9).length, 1)
  assert.deepEqual(describe([0, 1, 2, 3, 100]), {
    q1: 1,
    median: 2,
    q3: 3,
    iqr: 2,
    lo: 0,
    hi: 3,
    outliers: [100],
    count: 5,
  })
  assert.equal(describe([]), undefined)
  const scale = extent([-42, 19, 12])
  assert.ok(scale.low <= -42 && scale.high >= 19)
  assert.ok(extent([0]).ticks.length >= 2)
})
test('检索维度内是或关系，维度之间是且关系，本地标签不影响原始报告', () => {
  const data = facets(small, ['重点'])
  assert.ok(accepts(data, { 领域: ['资料', '其它'], 验证方式: ['组件测试'], 我的标签: ['重点'] }))
  assert.ok(!accepts(data, { 领域: ['对话'], 验证方式: ['人工测试'] }))
  assert.deepEqual(toggleFilter(toggleFilter({}, '我的标签', '重点'), '我的标签', '重点'), {})
  assert.ok(!Object.hasOwn(small.labels, '我的标签'))
  const list = indexLabels([small], { [small.id]: ['对话', '对话'] })
  assert.equal(list.get('领域')?.get('对话')?.length, 1)
  assert.equal(list.get('我的标签')?.get('对话')?.length, 1)
  assert.deepEqual(parseRoute('#/labels', [small]), { page: 'labels' })
})
test('筛选链接能跨页面保留仓库和公开标签，个人标签不出现在地址里', () => {
  const filters = {
    仓库: ['名字/订单'],
    领域: ['电话 + 配送', '退款 & 修改'],
    状态: ['新增偏差'],
    发现: ['新增偏差'],
  }
  for (const page of ['reviews', 'queue', 'gallery', 'findings'] as const) {
    const url = fragment({ page, filters: { ...filters, 我的标签: ['personal-only'] } })
    assert.ok(!url.includes('personal-only'))
    assert.deepEqual(parseRoute(url, [small]), { page, filters })
  }
  assert.deepEqual(parseRoute('#/reviews?repo=a/b&repo=a/b', [small]), {
    page: 'reviews',
    filters: { 仓库: ['a/b'] },
  })
  assert.deepEqual(parseRoute('#/labels?repo=a/b', [small]), { page: 'labels' })
})
test('深链完整保留特殊字符、同一时刻、反向版本、源码位置和矩阵筛选', () => {
  const c = cursorFor(small, {
    scene: 'stream',
    step: 3,
    peer: 3,
    mode: 'moments',
    view: 'C02',
    left: 'after',
    right: 'before',
    file: '目录/读取 & 写入.ts',
    line: 12,
    side: 'left',
  })
  const url = fragment({ page: 'detail', position: c })
  const p = parseRoute(url, [small]).position!
  for (const key of Object.keys(c) as (keyof typeof c)[]) assert.equal(p[key], c[key], key)
  const m = move(small, c, { view: 'C07', result: 'fixed' })
  assert.equal(parseRoute(fragment({ page: 'detail', position: m }), [small]).position?.result, 'fixed')
  assert.equal(move(small, m, { view: 'compare' }).result, undefined)
  assert.equal(move(small, c, { right: 'after' }).left, 'before')
  assert.equal(directional(small, c, 'regressed'), '仅右侧偏差')
  const fresh = move(small, c, { scene: 'one' })
  assert.equal(fresh.step, 0)
  assert.equal(fresh.file, undefined)
  assert.equal(fresh.mode, 'versions')
  assert.equal(cursorFor(small, { step: 880 }).step, 6)
  assert.equal(parseRoute('#/r/unknown/compare', [small]).page, 'reviews')
})
test('序列化后仍可用同一条链接查看原始对照，不把个人状态带入源数据', () => {
  const copy = normalizeReview(JSON.parse(JSON.stringify(toSpec(small))))
  assert.deepEqual(
    points(copy).map((p) => p.verdict),
    points(small).map((p) => p.verdict),
  )
  assert.equal(copy.id, small.id)
  const note: Annotation = {
    id: 'note',
    position: cursorFor(small, { step: 1 }),
    updated: '2026-12-20',
    kind: '缺陷',
    body: '检验原值',
    done: false,
  }
  assert.match(writeNotes([note], [small]), /预期为 4/)
  assert.match(reportMarkdown(small, [note]), /检验原值/)
  assert.doesNotMatch(reportMarkdown(small), /检验原值/)
  assert.doesNotMatch(JSON.stringify(toSpec(small)), /检验原值/)
  const csv = reportCsv(normalizeReview([{ label: '=SUM(1,2)', before: 1, after: 2 }]))
  assert.match(csv, /'=SUM/)
})
test('补丁按两个原始行号展开，保留文件名中的空格和中文，处理删除和二进制文件', () => {
  const raw = [
    'diff --git a/文件 名.ts b/文件 名.ts',
    '--- a/文件 名.ts',
    '+++ b/文件 名.ts',
    '@@ -4,2 +9,3 @@',
    ' ok',
    '-a',
    '+b',
    '+++x',
    'diff --git a/q b/q',
    '--- a/q',
    '+++ /dev/null',
    '@@ -1 +0,0 @@',
    '-x',
    'diff --git a/p.png b/p.png',
    'Binary files a/p.png and b/p.png differ',
  ].join('\n')
  const f = parsePatch(raw)
  assert.equal(f[0]!.path, '文件 名.ts')
  assert.equal(f[1]!.path, 'q')
  assert.equal(f[2]!.binary, true)
  assert.deepEqual(diffStat(raw), { files: 3, added: 2, removed: 2 })
  const rows = sideBySide(f[0]!.lines)
  assert.equal(rows[2]?.left?.old, 5)
  assert.equal(rows[2]?.right?.next, 10)
  assert.equal(rows[3]?.right?.text, '++x')
  assert.equal(rows[3]?.left, undefined)
  const view = normalizeReview({ patch: raw })
  assert.deepEqual(
    available(view).map((x) => x.id),
    ['B01', 'B07', 'C02'],
  )
  assert.equal(cursorFor(view).view, 'C02')
  const blocks = treemap(f, (x) => x.added + x.removed, 200, 100)
  assert.equal(blocks.length, 2)
  assert.equal(
    blocks.reduce((n, x) => n + x.w * x.h, 0),
    20000,
  )
})
test('栈聚合避免重复加总父区间，重叠轨道能分行，不合法父链不会无限递归', () => {
  const calls = [
    { id: 'a', label: '顶层', start: 0, end: 10 },
    { id: 'b', label: '读取', start: 0, end: 6, parent: 'a' },
    { id: 'c', label: '返回', start: 7, end: 10, parent: 'a' },
  ]
  const data = aggregateStacks([
    { label: '1', calls },
    { label: '2', calls },
  ])
  assert.equal(data.total, 20)
  assert.equal(data.flat.find((n) => n.name === '读取')?.duration, 12)
  assert.equal(data.overlap, false)
  assert.equal(packTracks(calls).length, 2)
  assert.equal(callTree([{ id: 'r', label: '异常', start: 1, end: 2, parent: 'r' }])[0]?.depth, 0)
})
test('图表选择优先保留可用的证据，桑基图每个时刻只走一条带', () => {
  const r = normalizeReview([
    { label: '没有列表', before: 1, after: 3 },
    { label: '列表', before: [0], after: [1] },
  ])
  assert.equal(viewPosition(r, 'C06').scene, 'case-2')
  const rows = points(small),
    data = flows(rows, 'before', 'after')
  assert.equal(data.links.flatMap((x) => x.items).length, rows.length)
  assert.equal(new Set(data.links.flatMap((x) => x.items)).size, rows.length)
  assert.equal(
    data.a.reduce((n, e) => n + e.size, 0),
    data.b.reduce((n, e) => n + e.size, 0),
  )
})
test('代码位置只跟随已声明的引用，返回行为视图时不携带上一行批注', () => {
  const r = normalizeReview({
    sources: [{ id: 'code', path: 'index.ts', start: 1 }],
    cases: [
      { before: 0, after: 1 },
      { source: 'code', before: 1, after: 1 },
    ],
  })
  assert.equal(locateSource(r, r.scenes[0]), undefined)
  assert.equal(locateSource(r, r.scenes[1])?.id, 'code')
  const old = cursorFor(r, { view: 'C02', file: 'index.ts', side: 'left', line: 8 })
  assert.equal(viewPosition(r, 'compare', old).line, undefined)
  assert.equal(move(r, old, { view: 'A02' }).file, undefined)
  assert.equal(old.line, 8)
})
test('导出双时刻、全版本、只看预期和代码时准确保留实际列、单位与行号方向', () => {
  const r = normalizeReview({
    versions: [
      { id: 'before', label: '旧版' },
      { id: 'after', label: '新版' },
      { id: 'third', label: '第三版' },
    ],
    cases: [
      {
        label: '消费',
        unit: '元',
        steps: [
          { label: '开始', expected: 6, actual: { before: 1, after: 2, third: 3 } },
          { label: '退款', expected: 0, policy: 'observe', actual: { before: 4, after: 5, third: 6 } },
        ],
      },
    ],
  })
  const position = cursorFor(r, { mode: 'moments', step: 0, peer: 1 })
  const note: Annotation = {
    id: 'm',
    position,
    kind: '建议',
    updated: '2026/12/20',
    done: false,
    body: '确认退款',
  }
  const text = writeNotes([note], [r])
  assert.match(text, /开始 · 新版 为 2 元，预期为 6 元/)
  assert.match(text, /退款 · 新版 为 5 元/)
  assert.doesNotMatch(text, /旧版|预期为 0/)
  assert.match(writeNotes([{ ...note, position: { ...position, view: 'C03' } }], [r]), /第三版 为 3 元/)
  assert.doesNotMatch(writeNotes([{ ...note, position: { ...position, view: 'C04' } }], [r]), /旧版/)
  const code = writeNotes(
    [{ ...note, position: { ...position, file: 'amount.ts', view: 'C02', line: 4, side: 'left' } }],
    [r],
  )
  assert.match(code, /旧版 · .amount\.ts#L4/)
  assert.doesNotMatch(code, /开始|退款 ·/)
})
test('同一条 MR 推送新提交后，旧批注和已读记录仍属于原快照', () => {
  const sample = {
    id: 'order-12',
    base: 'v1',
    head: 'v2',
    scenarios: [{ id: 'one', label: '下单', before: 1, after: 2, expected: 1 }],
  }
  const old = normalizeReview(sample)
  const next = normalizeReview({ ...sample, head: 'v3' })
  const position = cursorFor(old)
  const note: Annotation = {
    id: 'n',
    position,
    body: '仅旧版可见',
    kind: '建议',
    done: false,
    updated: '2026-12-20',
  }
  const keys = [pointKey(position)]
  assert.equal(pendingRows([old], keys)[0]?.seen, true)
  assert.equal(pendingRows([next], keys)[0]?.seen, false)
  assert.equal(sameRevision(next, position), false)
  assert.match(reportMarkdown(old, [note]), /仅旧版可见/)
  assert.doesNotMatch(reportMarkdown(next, [note]), /仅旧版可见/)
  assert.match(writeNotes([note], [next]), /v1 → v2/)
  assert.doesNotMatch(writeNotes([note], [next]), /下单/)
})
