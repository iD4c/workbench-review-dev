#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

/** 只读本地 Git 数据，不执行外部 diff、工作区钩子或远端命令。 */
function rawGit(repo, ...args) {
  return execFileSync('git', ['--no-pager', '-C', repo, '-c', 'core.quotepath=false', ...args], {
    encoding: 'utf8',
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' },
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}
/** 元信息移除换行，补丁和源码则保留有意义的行尾空格。 */
export function git(repo, ...args) {
  return rawGit(repo, ...args).trimEnd()
}
/** 锁定提交，后面的命令只使用完整哈希。 */
export function commit(repo, revision) {
  return git(repo, 'rev-parse', '--verify', '--end-of-options', revision + '^{commit}')
}
/** 在 Git 快照中读取行号对应的代码。 */
export function extractSource(repo, sha, part) {
  const body = rawGit(repo, 'show', sha + ':' + part.path)
    .replace(/\r?\n$/, '')
    .split(/\r?\n/)
  const start = Math.max(1, Number(part.start || 1))
  const end = Math.min(body.length, Number(part.end ?? start + 14))
  if (end < start) throw Error('超出文件行数 ' + part.path + ' 第 ' + start + ' 行')
  return { ...part, start, end, code: body.slice(start - 1, end).join('\n') }
}
/** 在本地分支和引用中优先识别平台的合并提交，避免只取最后一次提交。 */
function resolveRequest(repo, number) {
  const n = String(number).replace(/^#/, '')
  if (!/^\d+$/.test(n)) throw Error('合并请求编号需要数字。可用 --base 和 --head 指定其他提交。')
  let tip
  for (const ref of ['refs/pull/' + n + '/head', 'refs/merge-requests/' + n + '/head']) {
    try {
      tip = commit(repo, ref)
      break
    } catch {
      /* 本地可能只保留合并记录。 */
    }
  }
  const log = git(
    repo,
    'log',
    '--all',
    '--merges',
    '--fixed-strings',
    '--grep=(#' + n + ')',
    '--grep=Merge pull request #' + n + ' ',
    '--pretty=%H%x09%P%x09%s',
    '-24',
  )
  const match = log
    .split('\n')
    .map((line) => line.split('\t'))
    .find(
      ([, parents, subject]) =>
        subject && /merge pull request/i.test(subject) && (!tip || parents.split(' ')[1] === tip),
    )
  if (match) return { merge: match[0], tip }
  if (!tip) throw Error('本地没有 #' + n + ' 的合并记录或引用。请用 --head 指定末版，或用 --merge 指定合并提交。')
  return { tip }
}
/** 尚未合并时采用本地默认目标分支，对比共同祖先。允许显式 --base 覆盖。 */
function inferTarget(repo, head) {
  const candidates = [
    'refs/remotes/origin/HEAD',
    'refs/remotes/origin/develop',
    'refs/heads/develop',
    'refs/remotes/origin/main',
    'refs/heads/main',
    'refs/heads/master',
  ]
  for (const ref of candidates) {
    try {
      const target = commit(repo, ref)
      const base = git(repo, 'merge-base', target, head)
      if (base !== head) return { target, ref }
    } catch {
      /* 忽略不存在的本地分支。 */
    }
  }
  throw Error('本地未识别出该 MR 的目标分支。请用 --base 指定目标分支，或用 --merge 指定合并提交。')
}
/** 镜像目录名未必是仓库名。只从本地 remote 中保留末尾的项目路径，不复制域名、账号或地址参数。 */
export function repositoryName(repo) {
  const fallback = path.basename(path.basename(repo) === '.git' ? path.dirname(repo) : repo).replace(/\.git$/, '')
  try {
    const remote = git(repo, 'config', '--get', 'remote.origin.url')
    let slug = ''
    if (/^(https?|ssh|git):\/\//i.test(remote)) slug = new URL(remote).pathname
    else if (/^[^/\\\s]+@[^/\\\s]+:/.test(remote)) slug = remote.slice(remote.indexOf(':') + 1).split(/[?#]/)[0]
    const parts = slug
      .split('/')
      .filter(Boolean)
      .slice(-2)
      .map((v) => decodeURIComponent(v).replace(/\.git$/i, ''))
    if (parts.length && parts.every((x) => /^[\p{Letter}\p{Number}_.-]+$/u.test(x))) return parts.join('/')
  } catch {
    /* 没有远端配置的本地仓库可以继续使用目录名。 */
  }
  return fallback
}
/** 路径只用作提醒。是否影响用户界面仍要看具体改动和调用方。 */
function visualReminder(patch, data, first, second) {
  const paths = [...patch.matchAll(/^diff --git a\/.+? b\/(.+)$/gm)].map((match) => match[1])
  const file = paths.find(
    (p) =>
      !/(?:^|\/)(?:tests?|__tests__|fixtures|__snapshots__)\//i.test(p) &&
      !/\.(?:test|spec|d)\.[^.]+$/i.test(p) &&
      (/\.(?:[jt]sx|vue|svelte|astro|html?|css|scss|less|sass|xaml|qml)$/i.test(p) ||
        /(?:^|\/)(?:web|frontend|components|pages|views)\/.*\.[jt]s$/i.test(p)),
  )
  if (!file) return
  const scenes = data.scenarios || data.cases || []
  const paired = Object.values(scenes).some((s) =>
    (Array.isArray(s?.steps) ? s.steps : [s]).some((step) =>
      [first, second].every((k) => {
        const key = step?.images?.[k]
        return key && /^data:image\//i.test(data.media?.[key] ?? key)
      }),
    ),
  )
  if (!paired)
    return (
      file +
      ' 可能影响界面。未附同一步的两版截图。请在浏览器中运行两版页面或原组件，补充画面或说明未能验证的原因。'
    )
}
/** 支持本地两次提交、未合并的分支、已合并提交以及带有测试记录的输入。 */
export function collect(opts) {
  const repo = path.resolve(opts.repo || '.')
  const data = opts.data ?? {}
  let revision = opts.head ?? data.head
  let from = opts.base ?? data.base
  let merge = opts.merge,
    ref
  if (!revision && !merge && opts.mr) {
    const match = resolveRequest(repo, opts.mr)
    revision = match.tip
    merge = match.merge
  }
  if (merge) {
    const m = commit(repo, merge)
    from = from || commit(repo, m + '^1')
    revision = revision || commit(repo, m + '^2')
  }
  const head = commit(repo, revision || 'HEAD')
  if (!from && opts.mr) {
    const choice = inferTarget(repo, head)
    from = choice.target
    ref = choice.ref
  }
  const base = git(repo, 'merge-base', commit(repo, from || head + '^'), head)
  const meta = git(repo, 'show', '-s', '--format=%cs%n%s', head).split('\n')
  const title = opts.title || data.title || meta[1]
  const patch = rawGit(
    repo,
    'diff',
    '--no-ext-diff',
    '--no-textconv',
    '--find-renames',
    '--unified=4',
    base,
    head,
    '--',
    ...(opts.paths || []),
  ).replace(/\r?\n$/, '')
  const name = opts.name || data.repo || repositoryName(repo)
  const number = opts.mr ?? data.number
  const id = opts.id || data.id || name.split('/').at(-1) + '-' + (number || head.slice(0, 8))
  const notes = [...(Array.isArray(data.notes) ? data.notes : data.notes ? [data.notes] : [])]
  if (ref)
    notes.push(
      '根据本地 ' +
        ref +
        ' 推断目标分支，共同基线是 ' +
        base.slice(0, 10) +
        '。如实际合入分支不同，请用 --base 重新采集。',
    )
  const first = data.versions?.[0]?.id ?? 'before'
  const second = data.versions?.[1]?.id ?? 'after'
  const reminder = visualReminder(patch, data, first, second)
  if (reminder && !notes.includes(reminder)) notes.push(reminder)
  const sources = (Array.isArray(data.sources) ? data.sources : []).flatMap((s, i) => {
    try {
      if (s.code !== undefined) return s
      const sha =
        !s.version || s.version === second
          ? head
          : s.version === first
            ? base
            : commit(repo, data.versions?.find((v) => v.id === s.version)?.sha || s.version)
      return extractSource(repo, sha, s)
    } catch {
      notes.push(
        '第 ' +
          (i + 1) +
          ' 个源码区间读取失败 · ' +
          (s?.path || '未给出文件') +
          ' 第 ' +
          (s?.start || 1) +
          ' 行，请核对目标版本。',
      )
      return s?.path ? [s] : []
    }
  })
  return {
    ...data,
    ...(notes.length ? { notes } : {}),
    id,
    repo: name,
    number,
    base,
    head,
    title,
    url: opts.url || data.url,
    date: meta[0],
    sources,
    patch,
    method:
      data.method ||
      (data.scenarios || data.cases || data.tests || data.trace
        ? '本地 Git 快照，附有外部提供的执行记录。'
        : '本地 Git 快照，仅比较代码。尚未提供执行记录。'),
  }
}
/** 文件打包只接受证据目录内明确指向的位图，不跟随目录外链接。缺图仍保留原值。 */
export function withAssets(data, folder) {
  const root = fs.realpathSync(folder)
  const media = { ...data.media }
  const dedup = new Map(Object.entries(media).map(([id, v]) => [v, id]))
  const notes = [...(Array.isArray(data.notes) ? data.notes : data.notes ? [data.notes] : [])]
  const list = data.scenarios || data.cases
  if (!Array.isArray(list)) return data
  for (const [i, s] of list.entries()) {
    const steps = Array.isArray(s?.steps) && s.steps.length ? s.steps : [s]
    for (const [j, step] of steps.entries())
      for (const [version, filename] of Object.entries(step?.images || {})) {
        if (typeof filename !== 'string' || Object.hasOwn(media, filename) || /^data:image\//.test(filename))
          continue
        try {
          if (/^(?:[a-z]+:|[\\/])/i.test(filename)) throw Error('需提供相对路径')
          const target = fs.realpathSync(path.resolve(root, filename))
          const relative = path.relative(root, target)
          const ext = path.extname(target).toLowerCase()
          const mime = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.gif': 'gif', '.webp': 'webp' }[ext]
          if (!mime || relative.startsWith('..' + path.sep) || path.isAbsolute(relative))
            throw Error('截图应位于证据目录内')
          const value = 'data:image/' + mime + ';base64,' + fs.readFileSync(target).toString('base64')
          let id = dedup.get(value)
          if (!id) {
            let index = dedup.size
            do {
              id = 'shot-' + index++
            } while (Object.hasOwn(media, id))
            dedup.set(value, id)
            media[id] = value
          }
          step.images[version] = id
        } catch {
          notes.push(
            '场景 ' +
              (i + 1) +
              ' 第 ' +
              (j + 1) +
              ' 步 · ' +
              version +
              ' 截图未能载入，请检查证据目录内的相对路径。',
          )
          delete step.images[version]
        }
      }
  }
  return { ...data, ...(notes.length ? { notes } : {}), ...(Object.keys(media).length ? { media } : {}) }
}
/** 将同一命令用于新 MR 和构建随附样例。 */
function main() {
  const names = ['repo', 'name', 'base', 'head', 'merge', 'mr', 'title', 'id', 'url', 'evidence', 'out']
  const { values: v } = parseArgs({
    options: {
      ...Object.fromEntries(names.map((k) => [k, { type: 'string' }])),
      path: { type: 'string', multiple: true },
      help: { type: 'boolean' },
      force: { type: 'boolean' },
    },
  })
  if (v.help || !Object.keys(v).length) {
    console.log('node scripts/collect.mjs --repo <仓库> --mr 123 --out report.json')
    console.log('可选 --base <目标分支> --head <末版> 或 --merge <合并提交>，省略时根据本地记录查找。')
    console.log('--name <组织/仓库>  --id <审阅标识>  --title <标题>  --url <原请求地址>')
    console.log('--evidence <本地采样.json>  --path <文件或目录，可重复>  --force 允许替换已有输出')
    console.log('只读取本地 Git。省略 --name 时优先取 origin 的项目名，找不到时用目录名。')
    return
  }
  const evidence = v.evidence ? JSON.parse(fs.readFileSync(v.evidence, 'utf8').replace(/^\uFEFF/, '')) : {}
  const data = v.evidence
    ? withAssets(
        Array.isArray(evidence) ? { scenarios: evidence } : evidence,
        path.dirname(path.resolve(v.evidence)),
      )
    : {}
  const entry = collect({ ...v, data, paths: v.path })
  const target = path.resolve(
    v.out || 'dist/' + entry.id.replace(/[^\p{Letter}\d._-]+/gu, '-') + '.review.json',
  )
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, JSON.stringify(entry, null, 2), { flag: v.force ? 'w' : 'wx' })
  for (const note of entry.notes || []) console.warn(note)
  console.log(entry.base.slice(0, 8) + ' → ' + entry.head.slice(0, 8) + '  ' + target)
}
if (
  process.argv[1] &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main()
  } catch (error) {
    console.error(
      error.code === 'EEXIST'
        ? '输出文件已存在。换个文件名，或用 --force 更新 ' + error.path
        : String(error.stderr || error.message).trim(),
    )
    process.exitCode = 1
  }
}
