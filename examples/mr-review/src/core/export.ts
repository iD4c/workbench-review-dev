import type { Review, Annotation, Value } from './types'
import { counts, display, needsAttention, points, reference, verdictOrder, verdicts, sameRevision } from './engine'
import { findingText } from './findings'
import { writeNotes } from './personal'

/** 保留用户内容，防止多行数据破坏 Markdown 表格。 */
function field(value: unknown) {
  return String(value ?? '')
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/\r?\n/g, ' ')
}
/** 在数据中没有独立预期时，只描述测到的变化。 */
function value(v: Value | undefined, unit?: string) {
  return field(display(v, unit))
}
/** 生成可带回代码平台的审阅草稿，不上传、也不自动决定是否合入。 */
export function reportMarkdown(review: Review, notes: Annotation[] = []) {
  const [l, r] = review.versions
  const rows = points(review),
    focus = rows.filter((p) => needsAttention(p.verdict)),
    n = counts(rows)
  const lines = ['# ' + review.repo + ' ' + reference(review) + ' · ' + review.title, '']
  if (review.url) lines.push('[原始请求](' + review.url + ')', '')
  lines.push(review.summary || review.method || '', '')
  lines.push(
    '## 版本与范围',
    '',
    ...review.versions.map((v) => '- ' + v.label + '  ' + (v.sha || v.note || v.id)),
    '',
  )
  if (rows.length)
    lines.push(
      review.scenes.length +
        ' 个场景，' +
        rows.length +
        ' 个采样时刻。' +
        verdictOrder
          .filter((k) => n[k])
          .map((k) => verdicts[k].label + ' ' + n[k])
          .join('，') +
        '。',
      '',
    )
  if (review.findings?.length)
    lines.push('## 审阅发现', '', ...review.findings.map((f) => findingText(review, f) + '\n'), '')
  if (review.tests.length)
    lines.push(
      '## 测试执行',
      '',
      '| 套件 | ' + review.versions.map((v) => field(v.label)).join(' | ') + ' |',
      '| --- | ' + review.versions.map(() => '---').join(' | ') + ' |',
      ...review.tests.map(
        (s) =>
          '| ' +
          field(s.label) +
          (s.note ? '（' + field(s.note) + '）' : '') +
          ' | ' +
          review.versions
            .map((v) => {
              const t = s[v.id]
              return typeof t === 'string'
                ? field(t)
                : typeof t?.pass === 'number'
                  ? t.pass + ' / ' + t.total
                  : '—'
            })
            .join(' | ') +
          ' |',
      ),
      '',
      '各行单独统计，横杠表示未提供。',
      '',
    )
  if (focus.length)
    lines.push(
      '## 需要复核的记录',
      '',
      '同一问题可能涉及多个时刻。未给出预期的变化需要另行判断。',
      '',
      '| 场景与步骤 | ' + field(l!.label) + ' | ' + field(r!.label) + ' | 预期 | 结果 |',
      '| --- | --- | --- | --- | --- |',
      ...focus.map(
        ({ scene: s, frame: f, verdict: k }) =>
          '| ' +
          field(s.label + ' · ' + f.label) +
          ' | ' +
          value(f.values[l!.id], f.unit) +
          ' | ' +
          value(f.values[r!.id], f.unit) +
          ' | ' +
          (f.policy === 'observe' || f.expected === undefined ? '仅观察' : value(f.expected, f.unit)) +
          ' | ' +
          verdicts[k].label +
          ' |',
      ),
      '',
    )
  if (review.sources.length)
    lines.push(
      '## 源码依据',
      '',
      ...review.sources.map(
        (s) => '- \u0060' + s.path + '#L' + s.start + (s.end ? '-L' + s.end : '') + '\u0060 ' + (s.note ?? ''),
      ),
      '',
    )
  if (review.method && review.summary) lines.push('## 采样方法', '', review.method, '')
  for (const item of review.notes || []) lines.push(item, '')
  const local = notes.filter((n) => sameRevision(review, n.position))
  if (local.length) lines.push(writeNotes(local, [review]))
  return lines.join('\n')
}
/** 防止直接打开 CSV 的表格程序把用户输入当作公式。 */
function csvCell(value: unknown) {
  const raw = String(value ?? '')
  const escaped = typeof value === 'string' && /^\s*[=+\-@]/.test(raw) ? "'" + raw : raw
  return '"' + escaped.replaceAll('"', '""') + '"'
}
/** 供其他工具统计的逐时刻 CSV，保留单位和全部版本结果。 */
export function reportCsv(review: Review) {
  const header = ['场景', '步骤', '事件', '单位', '预期', ...review.versions.map((v) => v.label), '对照结果']
  const data = points(review).map(({ scene, frame: f, verdict: v }) => [
    scene.label,
    f.label,
    f.event,
    f.unit,
    f.policy === 'observe' || f.expected === undefined ? '仅观察' : display(f.expected),
    ...review.versions.map((k) => display(f.values[k.id])),
    verdicts[v].label,
  ])
  return '\uFEFF' + [header, ...data].map((row) => row.map(csvCell).join(',')).join('\r\n')
}
