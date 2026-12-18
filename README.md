# workbench-review-dev

一个为开发者制作交互式可视化软件说明和审阅台的 Codex Skill。

选定一个功能，先看它有哪些业务线、各从哪里进入、怎样分支和循环、结果反馈给谁。选中任一关键节点，展开处理规则、数据变化和对应代码位置。即使没有运行记录，也能探索这些机制。

选中一次执行后，可以在同一流程中核对实际经过的路径、尝试次数与最终结果。例如，界面显示“发布完成”，可以继续检查哪些目标收到了请求、哪些经历了重试、哪些有生效回执。缺少依据的部分标为未知。

界面以 Material Design 3 为基础，借鉴 Linear 的布局秩序。优先让人看清关系、同时比较和快速定位。流程审阅可以展开节点检查器，批量核对则把空间留给矩阵。

## 安装

将仓库根目录的 `SKILL.md`、`agents/` 和 `references/` 一起放入 Codex 的 `skills/workbench-review-dev/` 目录。也可以在目标目录尚不存在时直接克隆。

**PowerShell**

```powershell
$codexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { "$HOME/.codex" }
git clone https://github.com/iD4c/workbench-review-dev.git "$codexHome/skills/workbench-review-dev"
```

**macOS / Linux**

```sh
git clone https://github.com/iD4c/workbench-review-dev.git "${CODEX_HOME:-$HOME/.codex}/skills/workbench-review-dev"
```

重新启动 Codex，在要审阅的项目里输入 `$workbench-review-dev`。Skill 本身无需启动服务，生成的工作台按选定的承载方式启动。

## 调用示例

**直接开发**

> 使用 $workbench-review-dev 为批量导入做一个工作台。我想先看懂完整流程，再展开一条记录，核对它经历了哪些处理。

**带着疑问开发**

> 使用 $workbench-review-dev 做一个只读工作台。保存最终成功了，但我怀疑重试产生了重复写入。帮我区分提交次数、尝试次数和实际生效次数。

**先评估投入**

> 使用 $workbench-review-dev 看当前项目哪些功能最值得做审阅工作台。按风险和接入成本排序，给出依据和最小方案，先不要改代码。

可以指定观察维度、视图分组、表现形式和交互限制。缺少运行证据时，应当看得出哪些是静态实现、哪些是实测、哪些仍然未知。工作台默认只读，实验和真实写入另行限定范围。

## 第一次开发和卸载

新建时通常只问一题，**工作台做在哪里？** Agent 会先查看项目，推荐最合适的方式并简述备选，例如原界面侧栏、独立 HTML 或开发专用页面。等你选择后再动手，其余细节按项目推荐处理。

你可以直接回复“按推荐”。如果一开始就说“做成独立 HTML”，或继续开发同一工作台，Agent 会沿用已确定的方式。只有关键歧义、要求冲突或缺少必要授权时才会追问。

每个工作台都应交付一键卸载入口。具体按钮或命令随宿主而定，由 Agent 在项目中实现并在副本中验证。卸载只针对该工作台，保留业务数据和用户导出。也可向 Agent 提出请求，例如「使用 $workbench-review-dev 卸载批量导入工作台」。

## 怎样判断工作台好不好用

1. 不加载运行记录，试着说明有哪些入口、一条业务线如何结束、改变哪个条件会走向另一条分支。选一个节点，找到规则和实现依据。
2. 选一次实际执行，从节点查看当时的判断和结果，再从疑问回到流程。若缺失关键记录，界面应当说明哪些结论无法确认。
3. 走一遍常用操作，检查是否需要记住上一页的数值、反复切换或返回后重新定位。

- [Skill 入口](SKILL.md) 说明交付范围和工作流程。
- [功能分析与视图设计](references/design.md) 说明如何识别业务线、控制阅读粒度和定位审阅问题。
- [界面设计与信息效率](references/ui-design.md) 说明布局、密度和交互的取舍及检查方式。
- [表现形式库](references/selection.md) 从阅读深度和 10 类认知活动查找 45 种表现形式与交互方式。
- [方案推荐、接入方式与一键卸载](references/integration.md) 包含首次交互示例、各类应用的内嵌策略和卸载验收。
- [证据、联动与验收](references/evidence.md) 给出机制与执行的关联规则、交接示例和验收任务。
