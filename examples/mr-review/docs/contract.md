# 一份审阅记录怎么写

网页可以读取一份对象、多份对象组成的数组、`{ "reviews": [...] }` 或简写的场景列表。`scenarios` 也可以写成 `cases`，或以场景名为键的字典。需要分享定位链接时，给 MR、场景和代码片段各起一个稳定的 `id`。

```json
{
  "id": "order-8",
  "title": "满 100 元免运费",
  "labels": { "领域": ["订单"], "改动": ["缺陷修复"] },
  "scenarios": [
    { "label": "刚好 100 元", "before": 8, "after": 0, "expected": 0, "unit": "元" }
  ]
}
```

需要更多时刻时，将取样写进 `steps`。同一场景的输入、单位、来源和测量名称都只写一次。可直接使用[完整小样](../templates/minimal.review.json)。

## 记录层

| 字段 | 约定 |
| --- | --- |
| `id`、`repo`、`number`、`title`、`url`、`date` | 推荐将仓库和 MR 编号组成稳定 ID。编号可为文字，日期建议使用 `YYYY-MM-DD`。链接只接受不含用户名和密码的 HTTP(S) 地址。 |
| `summary`、`method`、`notes` | 摘要说结果，方法说明实际运行了什么、替换了哪些依赖。`notes` 是报告内的公开说明，与浏览器个人批注分开。 |
| `labels`、`tags` | 以组名映射到标签数组。支持单个文本。常用组有「领域」「改动」「验证方式」。顶层 `tags` 归入「主题」。 |
| `base`、`head`、`versions` | 原始比较使用前两版。未指定时默认 `before` 和 `after`。附加版本用 `{ "id": "candidate", "label": "候选修正", "sha": "..." }`。候选和历史参考版不影响列表的结论。 |
| `patch` | Git 统一差异文本。只提供它也可以查看改动、文件树和改动分布。 |
| `sources` | 每段有 `id`、`path`、`start`，可加 `end`、`focus`、`code`、`version` 和 `note`。行号从 1 开始，首尾均计入，`focus` 是要高亮的绝对行号数组。 |
| `tests` | 按套件列出实际通过数和总数。例 `{"label":"金额计算","before":{"pass":3,"total":4},"after":{"pass":5,"total":5}}`。也可给一段文字。不同套件可能重叠，不能相加估计覆盖率。 |
| `scenarios` | 用户可复现的一次操作或一组输入，按展示顺序写。每个场景至少有一次取样。 |
| `initial` | 首次打开的位置。例如 `{"case":"threshold","step":2,"peer":3,"mode":"moments"}`。`view` 可指定视图编号。 |
| `views` | 优先推荐的视图编号数组。不会凭空增加材料不足的视图，参见[清单](views.md)。 |
| `findings` | 审阅者归纳的发现。可以是标题，也可带分类、依据、建议与位置。 |
| `media`、`trace` | 共享图片字典与真实调用记录，可选。 |
| `structure` | 以问题为起点的过程讲解、静态依赖和按源码梳理的传递步骤。 |
| `renderer`、`extension` | 由宿主注册的展示组件或实验。没有扩展仍可读原始值。 |
| `downloads` | 可选的文本附件列表。每份提供 `label`、`filename` 和 `content`，例如额外的测试补丁。 |

标签筛选在同一组内取并集，不同组间取交集。「领域」同时选择订单与配送，再选「验证方式」中的组件测试，就会保留这两个领域中做了组件测试的审阅。仓库、状态、发现和个人标签由界面生成，原始数据不必再写。证据类型会按截图、事件序列、测试和补丁补齐。

标签总表里点编号查看某条 MR，点发现数量查看对应结论。切换审阅列表、审阅发现、待复核和视图库时会沿用当前标签。进入分类总表或个人批注时恢复全局范围。「发现」组在发现页按结论分类过滤，其他页按含有这些发现的 MR 过滤。「状态」组始终按整条 MR 的首要状态过滤。

地址中用 `repo` 指定仓库，用 `label.组名` 指定一个标签，同组可多次出现。例如 `#/findings?repo=team/orders&label.领域=配送`。只有原报告内的分类进入地址，自定义的个人标签、搜索词和已读进度不会写进去。接收者需要有相同的报告才能打开链接。

## 场景与取样

```json
{
  "id": "timer-12",
  "title": "切回活动页面后，计时连续",
  "versions": [
    { "id": "before", "label": "改动前" },
    { "id": "after", "label": "待审版" },
    { "id": "candidate", "label": "本地实验" }
  ],
  "scenarios": [{
    "id": "reopen", "label": "切走 3 秒再回来",
    "input": { "初始读数": 10 }, "tags": ["恢复"], "unit": "秒", "measure": "已用时",
    "source": "read",
    "steps": [
      { "label": "离开", "actual": { "before": 10, "after": 10, "candidate": 10 }, "expected": 10 },
      { "label": "切回", "event": "resume", "actor": "页面", "target": "计时器",
        "before": 0, "after": 13, "actual": { "candidate": 13 }, "expected": 13,
        "detail": { "after": { "已过毫秒": 13000 } } }
    ]
  }],
  "sources": [{ "id": "read", "path": "clock.ts", "start": 7, "note": "计时起点的读取处" }],
  "findings": [{
    "kind": "修复验证", "title": "切回页面后读数连续",
    "body": "切走前 10 秒，切回时已经过 3 秒，待审版显示 13 秒。",
    "anchors": [{ "scene": "reopen", "step": 2, "label": "看切回时的读数" }],
    "sources": ["read"]
  }]
}
```

这是格式示例，实际报告应保留真实输入和结果。`before`、`after` 是 `actual.before`、`actual.after` 的简写。可用数字、文字、布尔值、对象、数组和 `null`。`detail` 里的补充字段不参与主值比较。

- `expected` 由需求、独立计算或业务约定给出。没有明确要求时，省略它或设置 `policy: "observe"`。在场景上指定的 `policy`、`measure`、`unit`、`source` 可按步覆盖。
- `null`、`false`、`0` 和空字符串是已记录的值。省略某版本才表示未取到。对象忽略字段排列，数组保留元素次序。数字使用精确值，涉及精度容差的业务可在采样器中输出约定好的结果，原始读数放进 `detail`。
- 版本对照按同一时刻比较。双时刻使用右侧选中的版本，分别读取 `step` 和 `peer`。`all` 展示所有版本，`expected` 展示独立预期和右侧实测。
- `initial.step`、`initial.peer`、`findings.anchors[].step`、`trace.step` 和地址里的步骤从 1 开始。组件回调中 `cursor.step`、`cursor.peer` 与 `frame.index` 从 0 开始。
- 场景标签可在矩阵里筛选。步骤声明 `actor` 和 `target` 后，时序图按记录顺序画出收发双方。没有实际开始、结束时刻时不推断耗时。
- `findings` 可归纳多个时刻。`kind` 可用「新增偏差」「仍有偏差」「待确认」「修复验证」或自定义文字。`advice` 是建议，`anchors` 可加 `view`、`mode`、`peer`、`left` 和 `right`。坏引用只影响这一条，具体位置列在证据页。

## 类图与数据流

在记录顶层放一份 `structure`。用一个用户看得见的结果组织一条数据流，优先解释哪个值在什么条件下发生了变化。下面用一份教学数据展示“看过程”怎样关联源码和实测。

```json
{
  "title":"满 100 元免运费",
  "scenarios":[{"id":"threshold","label":"商品合计 100 元","before":8,"after":0,"unit":"元","expected":0}],
  "sources":[
    {"id":"total","path":"cart.ts","start":6,"code":"const due = subtotal + shipping(subtotal)"},
    {"id":"rate","path":"shipping.ts","start":2,"code":"export function shipping(sum) { return sum >= 100 ? 0 : 8 }"}
  ],
  "structure":{
    "nodes":[
      {"id":"cart","name":"Cart","kind":"类","caption":"购物车","role":"汇总商品和运费。","fields":["subtotal","due"],"source":"total"},
      {"id":"fee","name":"shipping","kind":"函数","caption":"运费计算","role":"判断订单能否免运费。","change":"modified","source":"rate"}
    ],
    "links":[{"from":"cart","to":"fee","label":"计算运费","source":"total"}],
    "flows":[{
      "id":"exact","label":"刚好达到门槛","question":"买满 100 元还收运费吗？",
      "summary":"门槛现在包含正好 100 元的订单，运费从 8 元降为 0 元。",
      "scene":"threshold","step":1,
      "stages":[{"label":"结算","value":"商品共 100 元","hop":1},{"label":"运费返回购物车","value":"8 元变为 0 元","hop":2}],
      "steps":[
        {"from":"cart","to":"fee","label":"传入商品金额","detail":"传入的是商品小计，尚未加运费。","source":"total"},
        {"from":"fee","to":"cart","label":"返回 0 元","before":"超过 100 元才免运费。","detail":"金额等于门槛也可免运费。","source":"rate"}
      ]
    }]
  }
}
```

- `nodes` 保留代码原名 `name` 和实际类型 `kind`，中文短名用 `caption`，职责用 `role`，只列相关的 `fields` 和 `methods`。`change` 可用 `added`、`modified`、`removed`，省略表示上下文。`source` 和 `beforeSource` 引用顶层 `sources` 中对应版本的片段。
- `links` 的方向是调用者指向被依赖者。用动词标明关系，`note` 可解释为什么有关，`change` 标记增删改。`flows[].steps` 则按事件顺序记录值从谁传给谁，返回值的方向可以相反。`label` 简写发生了什么，`detail` 解释原因或结果，`before` 记录旧行为，`issue: true` 标记问题。每条关系尽量引用实际的 `source`。
- `question` 和 `summary` 先给出问题和白话回答。`stages` 精选几个关键环节，`hop` 指向该流从 1 开始的传递序号，省略整组时依次显示传递步骤。`scene` 与 `step` 指向场景和从 1 开始的取样序号。例如 `"compareFrom":1,"step":2` 并排显示同一待审版的两个时刻。对应截图的第一个 `regions` 框的说明也会显示在图上方。
- 只知道部分依赖时可以只写类图。没有实测时省略场景引用。`collect` 读取代码与材料，模型或作者核实并填写关系，网页负责排版和导航。按源码梳理的顺序不能代替实测调用跟踪 `trace`。

## 如何判定

| 条件 | 结果 |
| --- | --- |
| 任一版本没有记录 | 缺少记录 |
| 无独立预期，结果未变 | 仅观察 |
| 无独立预期，结果不同 | 变化待定 |
| 两版均符合预期 | 保持符合 |
| 原本偏离，新版符合 | 本次修复 |
| 原本符合，新版偏离 | 新增偏差 |
| 两版均偏离预期 | 仍有偏差 |

一条采样只记一次。复核队列收录缺少记录、变化待定、新增偏差和仍有偏差。列表的状态取优先级最高的一项。多个相邻时刻可能对应同一个原因，`findings` 的数量与队列数量各自独立。倒转版本或选候选版时，图中按左右两列描述结果，复核进度仍以原始两版计算。

## 截图、数值与追踪

- `images` 以版本 ID 为键，值可以是 `media` 的键或内嵌的 PNG、JPEG、WebP、GIF 数据地址。命令行也能读取该 JSON 所在目录内的相对图片路径，自动内嵌和去重。浏览器直接导入时请使用已内嵌图片的数据。
- `regions.after` 可填 `[{"label":"卡片","x":0.1,"y":0.3,"width":0.6,"height":0.1}]`。各值相对于原图宽高，原点在左上角。`metrics.after` 可填 `{"卡片 · 顶部 px":102.25}`。位置变化以同名读数相减，避免根据缩略图反推像素。
- 数值按 `measure` 与 `unit` 分开。附加指标以名称归组，建议在名称里带单位。箱线图采用 1.5 倍四分位距标记离群点，样本量较小时请点开原始记录判断。
- `trace` 可以包含 `label`、`unit`、`calls` 和更多独立的 `runs`。每次记录都可给 `scene`、`step`、`version`。调用项使用 `id`、`label`、`start`、`end`，可给 `parent`、`track`、`input`、`argument`、`output`。同一次记录的起止时间需要来自同一时钟，单位由父级声明。火焰图展示记录中的包含时间，插桩开销和并发区间会影响解释。

```json
{
  "label": "一次计费",
  "unit": "ms",
  "calls": [
    { "id": "root", "label": "总额", "start": 0, "end": 5 },
    { "id": "cost", "label": "运费", "parent": "root", "start": 1, "end": 3, "input": 100, "output": 0 }
  ]
}
```

## 复用与本地数据

同一份网页里重复导入同名记录时会追加序号。不同批次对照推荐固定 MR ID，并提供 `base` 与 `head`。批注、已看和最近位置按版本区分，个人标签随 MR 延续。如果没有版本信息，建议给不同批次设置不同 ID。浏览器可能限制本地文件的存储，重要批注请单独导出。
