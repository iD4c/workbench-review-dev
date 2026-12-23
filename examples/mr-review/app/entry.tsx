import { createRoot } from 'react-dom/client'
import { ReviewWorkbench, toSpec } from '../src'
import type { Review } from '../src'
import { extensions } from '../extensions'
import { documentHTML } from './document.mjs'

/** 导出时只复制静态程序和当前选择的报告。页面 DOM、其他 MR 和批注不参与生成。 */
function standalone(items: Review[]) {
  return documentHTML({
    data: { reviews: items.map(toSpec) },
    styles: document.getElementById('skin')!.textContent!,
    policy: document.getElementById('policy')!.getAttribute('content')!,
    script: document.getElementById('runtime')!.textContent!,
  })
}
const input = JSON.parse(document.getElementById('reports')!.textContent || '[]')
// 按页面路径保存进度，减少同一站点下不同报告的个人批注混用。
const storageKey = 'mr-review.v1:' + location.pathname
const root = createRoot(document.getElementById('app')!)
root.render(
  <ReviewWorkbench reports={input} storageKey={storageKey} extensions={extensions} standalone={standalone} />,
)
