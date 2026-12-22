# 用同一个工作台复审多个 MR

一条任务能置顶了，取消置顶后顺序还对吗？先看第 2 步，右边的「确认住宿」排到了最前。再看第 4 步，10:42 更新的「补交发票」反而排在 10:32 的车票后面。点「发现」里的 `task-order.js` 能看到原因。新版按置顶状态分组，组内漏掉了时间比较。

![取消置顶后，发票在旧版排第一，在新版排第二](docs/compare.png)

用同一套前端展示不同项目的审阅材料。Agent 或审阅者选择要验证的问题、运行用例、解释证据。页面负责把两版结果、预期、代码和结论放在一起，用统一的标签筛选多条 MR。业务特有的交互可以额外[注册 React 组件](docs/embed.md)。

## 跑三个案例

在仓库根目录执行。需要 Node.js 22.6 或更新版本、npm 和本机的 Edge 或 Chrome。若浏览器不在常见路径，可设置 `BROWSER_PATH` 指向 Chromium 系浏览器的可执行文件。

```sh
cd examples/mr-review
npm ci --ignore-scripts
npm run demo
```

双击 `dist/demo.html`。它可以离线打开，无需启动服务。浏览器实测用本地教学页面，另外两个案例随代码提供。

| 入口 | 动手验证 |
| --- | --- |
| 任务置顶 | 选第 2 步和第 4 步，切到叠图看同一行的位置变化。演示每次构建都会运行[两版排序函数](scripts/tasks.mjs)，重新采集画面和顺序。 |
| 满 100 元免运费 | 打开「更多视图 → 沙盒」，试 99、100 和 101。再到「分支实验」切换原价与实付口径。缺少优惠券规则的场景保留为「变化待定」。 |
| [Day.js PR #2337](https://github.com/iamkun/dayjs/pull/2337) | 在「类图与数据流」选小数秒。点第 3 步，再点 `index.js` 看毫秒余数的来源。点「时长对象」看依赖，点「看完整传递」看时序。 |

![先解释为什么多加半秒，再对照返回值和代码](docs/guide.png)

Day.js 使用[历史记录](fixtures/dayjs-2337.json)，包括四个固定提交、20 组加减法结果、两条加法调用记录和相应[许可](fixtures/DAYJS-LICENSE.txt)。可对照 `PT1.5S` 与直接传入 1500 毫秒的结果。演示读取当时的记录，未重新执行上游套件。图里的类和传递步骤由审阅者按源码整理，实际执行顺序和耗时需要另附调用记录。

## 换成自己的 MR

在本目录执行一次 `npm run build`，得到通用模板 `lib/standalone.html` 和 React 组件库。后续采集与生成 HTML 只需 Node.js 和本地 Git。模板也能直接打开并导入 JSON 或补丁。

```sh
npm run build
node scripts/collect.mjs --repo /path/to/project --base origin/main --head feature --out dist/change.json
node scripts/render.mjs --input dist/change.json --out dist/change.html
```

把路径和引用换成目标仓库中的实际版本。脚本取两端的共同祖先，保留基线、末版和补丁。也可用 `--mr 42` 查本地 MR 引用或合并记录。使用推断的目标分支时，请核对报告中的说明。采集不会拉取远端、切换分支或执行目标项目。

- **只有补丁**时可以直接执行 `node scripts/render.mjs --input change.diff --out dist/patch.html`，页面只展示已有材料。
- **补充实测**时，按[最小样例](templates/minimal.review.json)准备场景、操作和独立预期。重新采集时加上 `--evidence checks.json`，把发现、取样和代码合到对应版本。涉及 UI 时按[前端实测](docs/frontend.md)操作两个版本。用 `structure` 描述关键对象和数据流，详见[数据约定](docs/contract.md)。
- **复审与汇总**时，给 `render.mjs` 多次传入 `--input` 即可合并多条记录。同一 MR 的多轮结果可放进一条记录的 `versions`。保留一致的输入与步骤，用 `base` 和 `head` 区分每轮批注和阅读进度。只对有相应证据的报告开放[适用视图](docs/views.md)。

## 验证与清理

`npm run check` 执行类型检查、构建、单元和命令行测试，再离线打开三个案例及全部 45 个视图。测试截图在 `artifacts/`。用 `npm pack --ignore-scripts` 可把已构建的组件打包给宿主应用。

默认只读本地材料。点击原始 PR 链接会打开代码平台。生成的 HTML 可能内含源码和截图，分享前请核对可见范围。个人批注、收藏、标签和进度保存在当前浏览器。需要留存的批注可先导出，再从「使用说明」清除本页个人数据。

示例独立于根目录 Skill。试用产生的文件位于本目录的 `node_modules/`、`lib/`、`dist/` 和 `artifacts/`。移除前先保留自己的输入与输出，按[接入与卸载](../../references/integration.md)核对实例的文件和浏览器数据。
