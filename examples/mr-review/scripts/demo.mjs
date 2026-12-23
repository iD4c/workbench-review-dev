import path from 'node:path'
import { root, assemble } from './build.mjs'
import { taskSample } from './tasks.mjs'
import { readInput } from './render.mjs'

const [shipping] = readInput(path.join(root, 'templates/minimal.review.json'))
const [dates] = readInput(path.join(root, 'fixtures/dayjs-2337.json'))
// 只有演示使用运费试算组件。通用模板即使收到同样的 JSON，也只展示已有读数。
shipping.extension = { id: 'shipping' }
await assemble({
  plain: false,
  reports: [await taskSample(), shipping, dates],
  out: path.join(root, 'dist/demo.html'),
})
