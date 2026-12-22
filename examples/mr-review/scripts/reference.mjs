import fs from 'node:fs'
import path from 'node:path'
import { root } from './build.mjs'
import { catalog, families } from '../src/core/catalog.ts'

const needs = {
  cases: '至少一次行为取样',
  sequence: '同一场景有多个时刻',
  trace: '调用的起止时间',
  messages: '事件具备 actor、target',
  patch: 'Git 补丁',
  image: '至少一张内嵌截图',
  source: '源码引用',
  lists: '同一时刻有两份列表',
  numeric: '实测数字或附加指标',
  many: '三个或更多版本',
  lab: '宿主注册的业务实验组件',
  history: '三个或更多有序版本',
  trend: '场景内有重复测量的同名指标',
  tags: '场景标签',
  lineage: '能够定位源码的取样',
  operations: '记录调用输入与输出',
}
/** 清单直接读取实际注册表，防止代码和文档名称不一致。 */
function viewDocs() {
  const text = [
    '# 视图清单',
    '',
    '每个视图只读取当前报告的证据。图库可以切换样例和收藏，报告内的「更多视图」只展示在该报告可用的入口。位置、时长、调用关系都以采样为准。',
    '',
    '提供 [structure](contract.md#类图与数据流) 后，从报告中的「类图与数据流」进入。先在「看过程」选择问题和关键环节，点击中文角色看类图，点「看完整传递」读时序。这里的关系按源码整理，实测数据单独展示。',
    '',
  ]
  for (const f of families) {
    text.push('## ' + f, '', '| 编号 | 视图 | 适合回答 | 所需材料 |', '| --- | --- | --- | --- |')
    for (const x of catalog.filter((x) => x.family === f))
      text.push('| ' + [x.id, x.name, x.question, needs[x.need]].join(' | ') + ' |')
    text.push('')
  }
  text.push(
    '同一份输入可以支持多个视图。只提供补丁时有 B01、B07 和 C02。E01、E04、E05 和 E06 由宿主提供可执行的业务组件，JSON 不能注册脚本。更多说明见[数据约定](contract.md)与[接入指南](embed.md)。',
    '',
  )
  return text.join('\n')
}
/** 离线页面也在运行程序的注释中保留这些许可原文。 */
function thirdParty() {
  const text = [
    '# 第三方说明',
    '',
    '以下依赖用于通用页面。组件库外置 React、React DOM 和 Lucide，离线页面内嵌所需的部分，附带原始许可。示例业务代码的权利归各自权利人。源码中的第三方历史版本另附原始许可。',
    '',
  ]
  for (const name of ['react', 'react-dom', 'scheduler', 'lucide-react', '@dagrejs/dagre', '@dagrejs/graphlib']) {
    const dir = path.join(root, 'node_modules', name)
    const version = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version
    text.push(
      '## ' + name + ' ' + version,
      '',
      '```text',
      fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8').trim(),
      '```',
      '',
    )
  }
  return text.join('\n')
}
fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
fs.writeFileSync(path.join(root, 'docs/views.md'), viewDocs())
fs.writeFileSync(path.join(root, 'THIRD_PARTY.md'), thirdParty())
