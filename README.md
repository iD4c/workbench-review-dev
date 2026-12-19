# workbench-review-dev

一个为软件开发者制作只读审阅工作台的 Codex Skill。适合那些需要反复翻日志、找代码、对齐几份数据才能回答的问题。

例如，一次导入报了三次错，你想决定哪些行需要补导。工作台可以按原始行号对齐每次尝试和最终回执，把重试成功、跳过和缺回执的行分开。换一个批次，仍能用同一套方法核对。

## 两件事由你决定

- **你关注什么？** 最近遇到了什么现象，想从中判断什么？
- **工作台展示什么？** 你想看哪些对象、信息或差异，哪些内容需要放在一起比较？

可以直接说业务需求，无需知道数据库字段或先设计界面。Agent 会自己查代码和已有记录，每轮给出有依据的建议，等你选择或修正。两件事都明确后才动手开发。

## 调用示例

**只有功能名**

> 使用 $workbench-review-dev 给文件功能做个工作台。

Agent 先读项目，提出能用现有材料核对的具体问题。你选定关注点后，它会用项目材料在对话里做一份小样稿。你可以直接指出缺什么、多了什么，确认后再开发。

**已有问题**

> 使用 $workbench-review-dev 做个工作台。我在优化模型调用成本，想知道不同任务的消息前缀能复用到哪里。

Agent 会区分“前缀内容相同”和“服务端实际命中缓存”，说明现有记录分别能支持哪些判断，再与你确定要对齐哪些任务、比较哪些消息。

**已经清楚要看什么**

> 使用 $workbench-review-dev 做一个本地只读页面，检查重试有没有导致重复写入。按订单一行，列出请求次数、独立提交数和提交编号，能展开每次尝试。用已有导出，缺提交记录的标为未知。

如果材料足够，Agent 直接按要求开发。需要换数据来源或调整判断范围时，会先说明影响。

**只想了解功能**

> 使用 $workbench-review-dev 先帮我梳理批量导入的入口、处理过程和结果落点，列出值得进一步核对的问题，不改项目。

你会在对话中得到实现索引与建议。可以就此结束，也可以选择其中一个问题继续。

## 安装

把仓库中的 `SKILL.md`、`agents/` 和 `references/` 放到 Codex 的 `skills/workbench-review-dev/` 目录。目标目录尚不存在时也可以直接克隆。

**PowerShell**

```powershell
$codexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { "$HOME/.codex" }
git clone https://github.com/iD4c/workbench-review-dev.git "$codexHome/skills/workbench-review-dev"
```

**macOS / Linux**

```sh
git clone https://github.com/iD4c/workbench-review-dev.git "${CODEX_HOME:-$HOME/.codex}/skills/workbench-review-dev"
```

重新启动 Codex，在目标项目中输入 `$workbench-review-dev`。

## 使用和移除工作台

工作台可按项目情况在本地打开，或接入开发环境。交付时会说明如何打开、更换数据、复查一项结果和卸载。只有代码时能核对实现规则，实际发生了什么需要相应记录。

使用交付的卸载命令，或直接说“使用 $workbench-review-dev 卸载这个项目的导入工作台”。默认保留业务数据、用户导出和可复用的分析材料。需要清理指定的分析材料时请一并说明。

[查看 Skill 工作流程](SKILL.md)
