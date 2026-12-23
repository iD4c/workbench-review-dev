/** 一行补丁携带两个版本的原始行号。 */
export interface DiffLine {
  kind: 'add' | 'remove' | 'context' | 'header' | 'info'
  old?: number
  next?: number
  text: string
}
/** 文件重命名、二进制文件和空文件也能出现在列表中。 */
export interface FileChange {
  path: string
  from?: string
  added: number
  removed: number
  lines: DiffLine[]
  binary: boolean
}
/** 去掉 Git 内置前缀，尽可能还原带空格或中文的文件名。 */
function filename(raw: string) {
  const v = raw
    .replace(/\t.*$/, '')
    .trim()
    .replace(/^"(.*)"$/, '$1')
  return v.replace(/^[ab]\//, '')
}
/** 从 Git 的 unified diff 提取改动行和定位信息。不把内容中的 +++ 当成文件名。 */
export function parsePatch(raw: string): FileChange[] {
  const files: FileChange[] = []
  if (!raw.trim()) return files
  let f: FileChange | undefined,
    old = 0,
    next = 0,
    chunk = false
  const rows = raw.replace(/\r\n/g, '\n').split('\n')
  if (rows.at(-1) === '') rows.pop()
  for (const line of rows) {
    if (line.startsWith('diff --git ')) {
      const parts = line.slice(11).match(/^(.*?) (["]?b\/.*)$/)
      f = {
        path: filename(parts?.[2] || line.slice(11)),
        from: filename(parts?.[1] || ''),
        added: 0,
        removed: 0,
        binary: false,
        lines: [],
      }
      files.push(f)
      chunk = false
      continue
    }
    if (!f) {
      f = { path: '补丁', added: 0, removed: 0, binary: false, lines: [] }
      files.push(f)
    }
    if (!chunk && line.startsWith('--- ')) {
      const p = filename(line.slice(4))
      if (p !== '/dev/null') {
        f.from = p
        if (f.path === '补丁') f.path = p
      }
      continue
    }
    if (!chunk && line.startsWith('+++ ')) {
      const p = filename(line.slice(4))
      if (p !== '/dev/null') f.path = p
      continue
    }
    const match = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    if (match) {
      old = Number(match[1])
      next = Number(match[2])
      chunk = true
      f.lines.push({ kind: 'header', text: line })
      continue
    }
    if (chunk && line.startsWith('+')) {
      f.added++
      f.lines.push({ kind: 'add', next: next++, text: line.slice(1) })
    } else if (chunk && line.startsWith('-')) {
      f.removed++
      f.lines.push({ kind: 'remove', old: old++, text: line.slice(1) })
    } else if (chunk && line.startsWith(' ')) {
      f.lines.push({ kind: 'context', old: old++, next: next++, text: line.slice(1) })
    } else if (!line.startsWith('index ')) {
      if (/^(Binary files|GIT binary patch)/.test(line)) f.binary = true
      f.lines.push({ kind: 'info', text: line })
    }
  }
  return files
}
/** 汇总行数只用于补丁阅读，不把行数解释为风险。 */
export function diffStat(raw?: string) {
  const files = parsePatch(raw || '')
  return {
    files: files.length,
    added: files.reduce((n, f) => n + f.added, 0),
    removed: files.reduce((n, f) => n + f.removed, 0),
  }
}
/** 依据相邻增删块生成左右对照。保留不匹配的行，而不编造精确语义对应。 */
export function sideBySide(lines: DiffLine[]) {
  const rows: { left?: DiffLine; right?: DiffLine; wide?: DiffLine }[] = []
  let removed: DiffLine[] = [],
    added: DiffLine[] = []
  /** 输出一个变更块。 */
  function flush() {
    for (let i = 0; i < Math.max(removed.length, added.length); i++)
      rows.push({ left: removed[i], right: added[i] })
    removed = []
    added = []
  }
  for (const l of lines) {
    if (l.kind === 'remove') {
      if (added.length) flush()
      removed.push(l)
    } else if (l.kind === 'add') added.push(l)
    else {
      flush()
      rows.push(l.kind === 'context' ? { left: l, right: l } : { wide: l })
    }
  }
  flush()
  return rows
}
