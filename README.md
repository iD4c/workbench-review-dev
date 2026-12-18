# workbench-review-dev

一个用于设计、开发和验证软件审阅工作台的 Codex Skill。

当一次操作的结果看起来完全正确，怎样知道它有没有多发请求、漏掉步骤，或者在失败后重复写入？这个 Skill 帮助 Agent 从项目里找证据，把需要一起判断的信息放到可交互的视图中，让人能从异常查到具体执行记录。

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

重新启动 Codex，在要审阅的项目里输入 `$workbench-review-dev`。Skill 本身无需启动服务，生成的工作台沿用目标项目的运行方式。

## 从一个问题开始

**直接开发**

> 使用 $workbench-review-dev 为批量导入做一个工作台。我想从整批结果查到每条记录经历了哪些处理。

**带着疑问开发**

> 使用 $workbench-review-dev 做一个只读工作台。保存最终成功了，但我怀疑重试产生了重复写入。帮我区分提交次数、尝试次数和实际生效次数。

**先评估投入**

> 使用 $workbench-review-dev 看当前项目哪些功能最值得做审阅工作台。按风险和接入成本排序，给出依据和最小方案，先不要改代码。

可以指定观察维度、视图分组、表现形式和交互限制。缺少运行证据时，应当看得出哪些是静态实现、哪些是实测、哪些仍然未知。工作台默认只读，实验和真实写入另行限定范围。

## 第一次开发和卸载

首次开发时，Agent 会先只读了解项目，在同一次交互中列出**表现形式、承载方式、数据获取、操作权限、生命周期**，逐项给出推荐理由和备选。你可以回复“全部按推荐”，也可以说“独立 HTML、只读、本轮迭代复用，其余按推荐”。五项确定后再实现。同一工作台后续沿用选择，新工作台单独选择。

每个工作台都应交付一键卸载入口。具体按钮或命令随宿主而定，由 Agent 在项目中实现并在副本中验证。卸载只针对该工作台，保留业务数据和用户导出。也可向 Agent 提出请求，例如「使用 $workbench-review-dev 卸载批量导入工作台」。

## 怎样判断工作台好不好用

试着挑一个异常，从概览找到它的输入、实际执行和结果，再把相同范围交给另一位审阅者复核。把一份关键记录换成不完整的测试样本，检查结论是否随证据变弱而改变。

- [Skill 入口](SKILL.md) 说明交付范围和开发流程。
- [接入方式与一键卸载](references/integration.md) 说明各类应用的内嵌策略和卸载验收。
- [观察维度与视图组织](references/design.md) 说明如何发现被正确结果掩盖的问题。
- [表现形式库](references/selection.md) 从 10 类认知活动查找 45 种表现形式与交互方式。
- [接入、协作与验收](references/evidence.md) 给出证据核对方法、交接示例和验收任务。
