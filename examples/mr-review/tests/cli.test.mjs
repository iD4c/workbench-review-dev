import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { collect, git, withAssets } from '../scripts/collect.mjs'
import { readInput, renderReports } from '../scripts/render.mjs'
import { root } from '../scripts/build.mjs'

const out = path.join(root, 'artifacts')
fs.mkdirSync(out, { recursive: true })

/** 从最终文件中读取报告，检查生成时有没有带入多余记录或执行内容。 */
function embedded(html) {
  return JSON.parse(html.match(/<script id="reports" type="application\/json">(.+?)<\/script>/s)[1]).reviews
}

test('通用模板仅打包显式输入，导入内容不能结束 JSON 标签', () => {
  const [record] = readInput(path.join(root, 'templates/minimal.review.json'))
  const odd = { title: '</script><p>&$&', patch: 'diff --git a/a b/a' }
  const html = renderReports([odd, record])
  assert.deepEqual(embedded(html), [odd, record])
  assert.doesNotMatch(html, /tasks-12|dayjs-2337|freight-lab|<\/script><p>/)
  assert.deepEqual(embedded(renderReports([])), [])
})

test('两次引用同一张图只嵌入一次，缺图提示到具体步骤', () => {
  const dir = fs.mkdtempSync(path.join(out, 'media-'))
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  fs.writeFileSync(path.join(dir, 'pixel.png'), Buffer.from(png, 'base64'))
  const steps = [{ images: { before: 'pixel.png', after: 'pixel.png' } }, { images: { after: 'missing.png' } }]
  const data = withAssets({ scenarios: [{ steps }] }, dir)
  assert.deepEqual(Object.values(data.media), ['data:image/png;base64,' + png])
  assert.equal(steps[0].images.before, steps[0].images.after)
  assert.match(data.notes[0], /场景 1 第 2 步 · after/)
})

test('从已检出的本地历史取共同祖先、补丁和源码，不动当前分支', (t) => {
  const repo = path.resolve(root, '../..')
  if (!fs.existsSync(path.join(repo, '.git'))) return t.skip('源码压缩包没有 Git 历史')
  const head = git(repo, 'rev-parse', 'HEAD')
  if (git(repo, 'rev-list', '--count', '-2', head) === '1') return t.skip('仅检出了一个提交')
  const base = git(repo, 'rev-parse', 'HEAD^1')
  const data = { sources: [{ id: 'readme', path: 'README.md', start: 1, end: 1 }] }
  const result = collect({ repo, base, head, data })
  assert.deepEqual([result.base, result.head], [base, head])
  assert.equal(result.sources[0].code, git(repo, 'show', head + ':README.md').split(/\r?\n/)[0])
  assert.equal(result.scenarios, undefined)
  assert.equal(git(repo, 'rev-parse', 'HEAD'), head)
})

test('用一份本地补丁生成 HTML 时保留路径，避免覆盖已有输出', () => {
  const dir = fs.mkdtempSync(path.join(out, 'render-'))
  const patch = 'diff --git a/file b/file\n--- a/file\n+++ b/file\n@@ -1 +1 @@\n-old\n+new\n'
  const file = path.join(dir, 'one.diff')
  fs.writeFileSync(file, patch)
  const report = path.join(dir, 'one.html')
  const args = ['scripts/render.mjs', '--input', file, '--out', report]
  const options = { cwd: root, windowsHide: true, stdio: 'pipe' }
  execFileSync(process.execPath, args, options)
  assert.throws(() => execFileSync(process.execPath, args, options), /已经存在|已存在/)
  assert.equal(embedded(fs.readFileSync(report, 'utf8'))[0].patch, patch)
})
