import { openBrowser } from './browser.mjs'
import assert from 'node:assert/strict'

// 这是可以独立运行的教学改动。网页里展示的代码片段同时用作浏览器实验输入。
const common = ['/** 按置顶状态和更新时间排列任务。 */', 'function order(a, b) {']
const before = [...common, '  return b.minute - a.minute', '}']
const after = [...common, '  return Number(b.pinned) - Number(a.pinned)', '}']
const patch = [
  'diff --git a/task-order.js b/task-order.js',
  '--- a/task-order.js',
  '+++ b/task-order.js',
  '@@ -1,4 +1,4 @@',
  ' ' + common[0],
  ' ' + common[1],
  '-' + before[2],
  '+' + after[2],
  ' }',
].join('\n')
const initial = [
  { name: '核对车票', minute: 632, pinned: false },
  { name: '补交发票', minute: 615, pinned: false },
  { name: '确认住宿', minute: 545, pinned: false },
]
// 预期按教学题目手写，不依赖任一版本的比较函数。
const events = [
  ['载入任务', 'load', ['核对车票', '补交发票', '确认住宿']],
  ['置顶住宿', 'pin', ['确认住宿', '核对车票', '补交发票']],
  ['更新发票', 'edit', ['确认住宿', '补交发票', '核对车票']],
  ['取消置顶', 'unpin', ['补交发票', '核对车票', '确认住宿']],
]

/** 这个受控小页面只有三条虚构任务，截图和位置均从浏览器实际布局取得。 */
function board(code) {
  return `<!doctype html><html lang="zh"><meta charset="UTF-8"><style>
  *{box-sizing:border-box}body{font:15px "Microsoft Yahei",sans-serif;margin:0;padding:21px;color:#17332e;background:#f6f8f8}
  header{display:flex;align-items:center;gap:10px;margin-bottom:14px}h1{font-size:18px;line-height:26px;margin:0}
  header b{display:block;background:#136d5e;color:white;border-radius:7px;padding:4px 8px;font-size:13px}
  header small{margin-left:auto;font-size:13px;color:#586c67}
  article{border:1px solid #dce4e2;background:white;border-radius:9px;display:flex;align-items:center;gap:13px;padding:0 15px;height:52px;margin:9px 0}
  i{width:16px;height:16px;border-radius:5px;border:1.4px solid #8b9e98}
  time{margin-left:auto;font-size:13px;color:#667975}em{font-style:normal;color:#00674f;background:#dbf4eb;padding:3px 7px;font-size:12px;border-radius:5px}
  </style><body><header><b>✓</b><h1>出差待办</h1><small>3 项任务</small></header><main></main><script>
  ${code.join('\n')}
  const tasks = ${JSON.stringify(initial)}
  /** 按相同输入顺序更新数据，使用当前版本的比较函数计算显示顺序。 */
  function act(event) {
    if(event==='pin')tasks[2].pinned=true
    if(event==='edit')tasks[1].minute=642
    if(event==='unpin')tasks[2].pinned=false
    const rows = [...tasks].sort(order)
    document.querySelector('main').innerHTML=rows.map(t=>'<article><i></i><span>'+t.name+'</span>'+
      (t.pinned?'<em>已置顶</em>':'')+'<time>'+String(Math.floor(t.minute/60)).padStart(2,'0')+':'+
      String(t.minute%60).padStart(2,'0')+'</time></article>').join('')
  }
  </script></body></html>`
}

/** 记录可见标题、当前关注行的边界和住宿任务的位置，所有取样均在相同尺寸下完成。 */
async function capture(page, code) {
  await page.setContent(board(code))
  const readings = []
  for (const [, event] of events) {
    await page.evaluate((action) => window.act(action), event)
    const names = await page.locator('article span').allTextContents()
    // 修改发票之后，关注点转为它在同组内的位置。
    const label = event === 'edit' || event === 'unpin' ? '补交发票' : '确认住宿'
    const row = page.locator('article').filter({ hasText: label })
    const box = await row.boundingBox()
    const pinnedTask = await page.locator('article').filter({ hasText: '确认住宿' }).boundingBox()
    const { width, height } = page.viewportSize()
    const png = await page.screenshot({ type: 'png' })
    readings.push({
      names,
      top: pinnedTask.y,
      image: 'data:image/png;base64,' + png.toString('base64'),
      region: {
        label,
        x: box.x / width,
        y: box.y / height,
        width: box.width / width,
        height: box.height / height,
      },
    })
  }
  return readings
}

/** 生成只含公开可分发材料的练习，保留一项真实修复和一项新偏差。 */
export async function taskSample() {
  const browser = await openBrowser()
  try {
    const a = await browser.newPage({ viewport: { width: 440, height: 260 }, offline: true })
    const b = await browser.newPage({ viewport: { width: 440, height: 260 }, offline: true })
    const [base, head] = await Promise.all([capture(a, before), capture(b, after)])
    const media = {}
    const steps = events.map(([label, event, expected], i) => {
      const left = base[i],
        right = head[i]
      media['old-' + i] = left.image
      media['new-' + i] = right.image
      return {
        label,
        event,
        expected,
        before: left.names,
        after: right.names,
        actor: i ? '使用者' : '任务存储',
        target: '任务列表',
        images: { before: 'old-' + i, after: 'new-' + i },
        regions: { before: [left.region], after: [right.region] },
        metrics: { before: { '确认住宿 · 顶部 px': left.top }, after: { '确认住宿 · 顶部 px': right.top } },
      }
    })
    assert.deepEqual(steps[1].after, steps[1].expected)
    assert.deepEqual(steps[3].before, steps[3].expected)
    assert.notDeepEqual(steps[3].after, steps[3].expected)
    return {
      id: 'tasks-12',
      title: '任务置顶后，更新时间还管用吗？',
      repo: 'example/tasks',
      number: 12,
      summary: '教学练习。新版能把住宿任务置顶，但更新发票再取消置顶，最新的发票仍排在车票后面。',
      labels: { 领域: ['任务管理', '排序'], 改动: ['功能调整'], 验证方式: ['浏览器实测', '教学示例'] },
      method:
        '独立编写的演示数据和排序函数。两版在离线浏览器里执行同样的 4 个动作，逐步读取列表和截图。预期为置顶优先、同组按更新时间从新到旧。',
      scenarios: [
        {
          id: 'pin',
          label: '置顶、修改并取消置顶',
          source: 'order',
          tags: ['顺序', '取消置顶'],
          input: { 规则: '先置顶，同组按最后更新时间倒序', 修改: '10:42 更新补交发票' },
          steps,
        },
      ],
      media,
      patch,
      sources: [
        {
          id: 'order',
          path: 'task-order.js',
          start: 1,
          end: 4,
          focus: [3],
          code: after.join('\n'),
          note: '置顶标志相同时返回 0，稳定排序将沿用输入顺序。',
        },
      ],
      findings: [
        {
          kind: '新增偏差',
          title: '取消置顶后，最新的发票仍在第二位',
          body: '发票的更新时间从 10:15 变为 10:42。取消置顶后，旧版将它排第一，新版仍把 10:32 的车票放在前面。',
          advice: '置顶状态相同时继续比较更新时间，并补充先编辑再取消置顶的测试。',
          sources: ['order'],
          anchors: [
            { scene: 'pin', step: 4, label: '对比末步' },
            { scene: 'pin', step: 4, view: 'C06', label: '看排序变化' },
          ],
        },
        {
          kind: '修复验证',
          title: '置顶后，住宿任务确实移到首行',
          body: '第 2 步的两张截图可以看到，旧版仍在末行，新版已经排在第一行。',
          sources: ['order'],
          anchors: [
            { scene: 'pin', step: 2, label: '看置顶' },
            { scene: 'pin', step: 2, view: 'E02', label: '叠图对照' },
          ],
        },
      ],
      initial: { case: 'pin', step: 2 },
      views: ['E02', 'A10', 'B08', 'C06', 'A04', 'A05'],
    }
  } finally {
    await browser.close()
  }
}
