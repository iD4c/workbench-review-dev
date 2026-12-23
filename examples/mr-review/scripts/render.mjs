#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { withAssets } from './collect.mjs'
import { embeddedJson } from '../app/document.mjs'

/** 接受多种常见输入，保留简写的数组和未执行过测试的纯补丁。 */
function records(file, text) {
  if (/^(?:diff --git |--- .+\r?\n\+\+\+ )/.test(text)) return [{ title: path.basename(file), patch: text }]
  const data = JSON.parse(text)
  if (Array.isArray(data?.reviews)) return data.reviews
  if (!Array.isArray(data)) return [data]
  if (
    !data.length ||
    data.some(
      (v) =>
        v &&
        typeof v === 'object' &&
        ['scenarios', 'cases', 'patch', 'tests', 'sources', 'trace', 'structure'].some((key) => key in v),
    )
  )
    return data
  return [{ title: path.basename(file), scenarios: data }]
}
/** 从每份输入旁收集本地位图。真正的判定由前端统一处理，命令行不改业务数据。 */
export function readInput(file) {
  try {
    const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
    return records(file, text).map((r) =>
      r && typeof r === 'object' ? withAssets(r, path.dirname(path.resolve(file))) : r,
    )
  } catch (error) {
    throw Error(file + ' · ' + error.message, { cause: error })
  }
}
/** 从预编译的通用工作台生成单文件报告，命令本身只使用 Node 内置模块。 */
export function renderReports(input) {
  const template = fs.readFileSync(new URL('../lib/standalone.html', import.meta.url), 'utf8')
  const data = { reviews: Array.isArray(input) ? input : Array.isArray(input?.reviews) ? input.reviews : [input] }
  const placeholder = '<script id="reports" type="application/json">{"reviews":[]}</script>'
  if (!template.includes(placeholder)) throw Error('缺少空白工作台，请在源码目录运行 npm run library。')
  return template.replace(
    placeholder,
    () => '<script id="reports" type="application/json">' + embeddedJson(data) + '</script>',
  )
}
/** 只包含用户指定的输入文件。输出目标已存在时可显式使用 --force 更新。 */
function main() {
  const { values: v, positionals } = parseArgs({
    options: {
      input: { type: 'string', multiple: true },
      out: { type: 'string' },
      force: { type: 'boolean' },
      help: { type: 'boolean' },
    },
    allowPositionals: true,
  })
  if (v.help) {
    console.log('review-render --input <报告或补丁> --out <网页>  可重复给出 --input，省略输入生成空白工作台。')
    return
  }
  const inputs = [...(v.input || []), ...positionals]
  const reports = inputs.flatMap(readInput)
  const file = path.resolve(v.out || 'review.html')
  const content = renderReports(reports)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content, { flag: v.force ? 'w' : 'wx' })
  console.log(reports.length + ' 份审阅  ' + file)
}
if (
  process.argv[1] &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main()
  } catch (e) {
    console.error(e.code === 'EEXIST' ? '输出文件已存在。换个文件名，或用 --force 更新 ' + e.path : e.message)
    process.exitCode = 1
  }
}
