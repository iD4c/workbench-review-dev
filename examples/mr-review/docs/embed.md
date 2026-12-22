# 将审阅台接到另一个项目

先看业务结果能否用数字、文字、数组、对象、截图或代码表达。通常只需要[一份数据](contract.md)。再考虑替换一个结果单元、加一个特定业务页，或让用户修改参数重跑。列表、过滤、搜索、批注、版本选择、导出和判断方式由工作台负责。

## 直接嵌入 React

本地安装 `npm install ./review-workbench-0.2.0.tgz`，项目应提供 React 与 React DOM 18.3 以上版本。工作台根据外层容器宽度布局。宿主需要提供高度，建议至少 480 像素。默认样式限定在 `.rw` 内，可用 `.my-panel .rw` 覆盖配色变量。

```tsx
import { ReviewWorkbench, type ReviewSpec } from 'review-workbench'
import 'review-workbench/style.css'

const reports: ReviewSpec[] = [{
  id: 'shipping-8',
  title: '满 100 元免运费',
  labels: { 领域: ['运费'], 验证方式: ['示例数据'] },
  scenarios: [{ id: 'limit', label: '刚好达到门槛', before: 8, after: 0, expected: 0, unit: '元' }]
}]

/** 宿主自己管理地址和标题，工作台使用独立的本地设置。 */
export function AuditPanel() {
  return (
    <section className="my-panel" style={{ height: '78vh', minHeight: 480 }}>
      <ReviewWorkbench
        title="运费审阅"
        reports={reports}
        routing="memory"
        storageKey="shipping.audit.v1"
        initialHash="#/r/shipping-8/compare/limit/1"
      />
    </section>
  )
}
```

- `reports` 接受普通 JSON。需要自己读取计算结果时用 `loadReviews(data)` 或 `normalizeReview(data)`。`points(review)` 展开采样，`counts` 聚合结果，`available(review, extensions)` 返回可用视图。
- 嵌入页面时使用 `routing="memory"`。地址、页面标题归宿主，弹窗限制在组件内，快捷键只在组件内生效。不同用户、项目或独立实例建议设置不同的 `storageKey`。
- 独立站点默认使用 `routing="hash"`。主要入口有 `#/reviews`、`#/labels`、`#/findings`、`#/queue`、`#/notes`、`#/gallery` 和 `#/r/报告ID/视图ID/场景ID/步骤`。使用 `fragment` 和 `parseRoute` 能处理需要转义的 ID。`onChange(route)` 可同步给外部页面。
- `labelGroups(reviews, personal)` 和 `indexLabels(reviews, personal)` 可在宿主复用标签分类，输入是标准化后的记录和可选的个人标签字典。`accepts(facets(review), filters)` 使用与界面相同的组合筛选规则。一个 MR 可以出现在多个标签下。
- 宿主若希望出现「独立网页」导出选项，可以提供 `standalone(reviews)` 回调，输入是标准化记录，返回完整 HTML 文本。命令行版和独立 HTML 已内置。React 组件本身不读取磁盘，不会自动打包外部业务代码。

## 可选的结果组件和专用页

```tsx
import { Button, DataValue, type Extension, type ResultProps, type ViewProps } from 'review-workbench'

/** 只在当前值为数字时使用价格显示，其他情况保留原始信息。 */
function Price({ value, frame }: ResultProps) {
  return typeof value === 'number'
    ? <strong>{value.toFixed(2)} {frame.unit}</strong>
    : <DataValue value={value} />
}

/** 页内位置交回工作台，确保返回、批注和场景仍对应同一个结果。 */
function OrderInput({ scene, select }: ViewProps) {
  return (
    <div>
      <DataValue value={scene.input} />
      <Button kind="border" onClick={() => select({view:'compare',mode:'versions'})}>回到两版对照</Button>
    </div>
  )
}

export const extensions: Extension[] = [{
  id: 'shipping',
  result: Price,
  views: [{ id: 'shipping-input', label: '订单明细', render: OrderInput }]
}]
```

将 `extensions` 传给 `ReviewWorkbench`。报告或某个场景设置 `renderer: "shipping"` 即可启用价格组件。报告设置 `extension: { id: "shipping" }` 可在「更多视图」里找到「订单明细」。单独注册一种也可以。

- `result` 接收当前版本、场景、步骤、主值、可选预期和紧凑显示标记。运行异常时保留原始值，便于定位问题。
- `views` 是项目自定义页面，使用独立 ID。`lab` 用于本地可重复实验，按 `cursor.view` 区分 E01、E04、E05、E06。实验参数可以写在 `review.extension.config`。只注册自己信任的组件，不执行 JSON 里的代码。
- `allowPreview: true` 允许在视图库缩略图中挂载扩展，仅对无副作用的展示组件启用。默认关闭。
- `select({step: 2})` 打开当前场景第三步。`select({scene:'limit',view:'compare',mode:'versions'})` 跳到另一个场景。第二个参数传 `true` 可替换当前历史项，适合连续播放。
- 自定义界面若显示当前对照结果，用 `directional(review,cursor,verdict)` 取得文案，避免把倒序比较看成原 MR 的新增偏差。

本例的 运费实验（源码在 `extensions/index.tsx`） 只在演示页注册。`npm run build` 生成的通用模板不会装入演示代码。

## 从 Node 程序生成网页

`review-workbench/collect` 和 `review-workbench/render` 只用于本地 Node 进程。网页不读取 Git 或调用系统命令。

```js
import { writeFileSync } from 'node:fs'
import { collect } from 'review-workbench/collect'
import { renderReports } from 'review-workbench/render'

const report = collect({
  repo: '../my-project',
  name: 'team/my-project',
  base: 'origin/main',
  head: 'my-branch',
  mr: 8,
  data: { title: '检查新分支', labels: { 领域: ['订单'] } }
})
writeFileSync('review.html', renderReports([report]), { flag: 'wx' })
```

`readInput(file)` 读取 JSON 或补丁，`withAssets(data, folder)` 可将本地相对图片打包。命令行传多个 `--input` 就能呈现多份报告。通用版不含特定业务扩展，缺少扩展时自动展示原始数据。开发自己的独立版可以从源码入口 `app/entry.tsx` 注册可信组件并导入对应样式。

## 用于审阅流程

建议每次只让采样脚本承担与业务有关的工作，生成一份小 JSON。把执行方法、失败样本和抽样限制写清楚。若使用模型归纳发现，可提供报告与代码片段，要求每条结论引用场景、步骤或源码，缺少业务约定就保留待确认。模型生成的结论可以由人修改，网页不会把它们当作计算测试结果的输入。
