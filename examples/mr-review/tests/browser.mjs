import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { root } from '../scripts/build.mjs'
import { openBrowser } from '../scripts/browser.mjs'
import { captureStep } from '../scripts/capture.mjs'
import { renderReports } from '../scripts/render.mjs'

const browser = await openBrowser()
const issues = []
const demo = pathToFileURL(path.join(root, 'dist/demo.html')).href
const output = path.join(root, 'artifacts')
fs.mkdirSync(output, { recursive: true })

/** 只打开本地页面，记录离线模式下仍然发起的网络请求。 */
async function newPage() {
  const page = await browser.newPage({
    offline: true,
    reducedMotion: 'reduce',
    locale: 'zh-CN',
    viewport: { width: 1400, height: 870 },
  })
  page.setDefaultTimeout(6000)
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) issues.push(r.url())
  })
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text())
  })
  return page
}

/** 从两个独立页面采集菜单，再用通用模板打开，确认首屏的图片与读数属于同一步。 */
async function pairedReport() {
  const targets = {}
  for (const [version, title] of [
    ['before', '旧菜单'],
    ['after', '新菜单'],
  ]) {
    const page = await newPage()
    await page.setContent('<details><summary>打开</summary><p>' + title + '</p></details>')
    await page.locator('summary').click()
    targets[version] = page.locator('details')
  }
  const step = await captureStep('展开菜单', targets)
  assert.match(step.actual.before, /旧菜单/)
  assert.match(step.actual.after, /新菜单/)
  const file = path.join(output, 'menu.html')
  fs.writeFileSync(file, renderReports([{ title: '菜单', scenarios: [{ label: '展开', steps: [step] }] }]))
  const report = await newPage()
  await report.goto(pathToFileURL(file).href)
  const images = report.locator('.compare .panels img')
  await images.first().waitFor()
  assert.deepEqual(await images.evaluateAll((els) => els.map((img) => img.src)), [
    step.images.before,
    step.images.after,
  ])
  await report.locator('.compare-options').getByText('叠图对照').click()
  await report.getByLabel('上层不透明度').waitFor()
  assert.equal(await report.locator('.layer-image img').count(), 2)
}

/** 确认任务置顶与取消置顶得出不同结论，检查讲解、类图、时序图和源文件跳转。 */
async function review(page) {
  await page.goto(demo + '#/r/tasks-12/compare/pin/2?mode=versions')
  await page.locator('.compare-options').getByText('本次修复').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.locator('.compare-options').getByText('新增偏差').waitFor()
  await page.locator('.compare .panels img').evaluateAll((els) => Promise.all(els.map((img) => img.decode())))
  await page.screenshot({ path: path.join(output, 'compare.png') })
  await page.goto(demo + '#/r/dayjs-2337/structure?flow=seconds')
  await page
    .locator('.guide-answer')
    .getByText(/500 毫秒/)
    .waitFor()
  await page.locator('.guide-step').filter({ hasText: '再加毫秒余数' }).click()
  assert.match(await page.locator('.guide-result').innerText(), /02\.000/)
  await page.screenshot({ path: path.join(output, 'guide.png') })
  await page.locator('.guide-reason .btn').first().click()
  await page.locator('.snippet .line-picked').first().waitFor()
  await page.goBack()
  await page.locator('.guide-actors button').first().click()
  await page.locator('.schema-symbol.picked').waitFor()
  await page.getByRole('button', { name: '时序图', exact: true }).click()
  await page.locator('.sequence .schema-label.picked').waitFor()
  await page.goto(demo + '#/findings?label.领域=运费')
  await page.locator('.finding').first().waitFor()
  assert.equal(await page.locator('.finding').count(), 2)
  await page.goto(demo + '#/r/shipping-8/E05/threshold/2')
  await page.locator('.freight-lab input').fill('98，99，100，101')
  assert.equal(await page.locator('.freight-lab tbody tr').count(), 4)
  assert.match(await page.locator('.freight-lab [data-changed=true]').innerText(), /100 元/)
}

/** 在图库逐一打开 45 个可用视图，核对进入后的内容和返回位置。 */
async function gallery(page) {
  await page.goto(demo + '#/gallery')
  await page.locator('.view-tile').first().waitFor()
  const ids = await page.locator('.view-tile').evaluateAll((tiles) => tiles.map((t) => t.dataset.view))
  assert.equal(new Set(ids).size, 45)
  for (const id of ids) {
    const tile = page.locator('[data-view="' + id + '"]')
    await tile.scrollIntoViewIfNeeded()
    await tile.locator('.miniature-body').waitFor()
    assert.equal(await tile.locator('.local-error,.empty').count(), 0, id)
    await tile.locator('.tile-title').click()
    await page.locator('[data-current-view="' + id + '"]').waitFor()
    assert.equal(await page.locator('.local-error,.view-space .empty').count(), 0, id)
    await page.goBack()
    await tile.waitFor()
  }
}

try {
  await pairedReport()
  const page = await newPage()
  await review(page)
  await gallery(page)
  // 使用同一浏览器中的另外一个键验证清理范围，避免误清其他工作台的批注。
  await page.evaluate(() => localStorage.setItem('other', 'keep'))
  assert.ok(await page.evaluate(() => localStorage.getItem('mr-review.v1:' + location.pathname)))
  await page.getByRole('button', { name: '使用说明', exact: true }).click()
  await page.getByRole('button', { name: '清除本页个人数据' }).click()
  await page.getByRole('button', { name: '确认清除' }).click()
  assert.equal(await page.evaluate(() => localStorage.getItem('mr-review.v1:' + location.pathname)), null)
  assert.equal(await page.evaluate(() => localStorage.getItem('other')), 'keep')
  assert.deepEqual(issues, [])
  console.log('离线实测通过。双版截图、逐步对照、讲解与代码、筛选、试算和 45 种视图均可用。')
} finally {
  await browser.close()
}
