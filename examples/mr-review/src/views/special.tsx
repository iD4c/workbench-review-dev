import { Empty } from '../ui/atoms'
import { useReport } from '../ui/host'
import { Files } from './files'
import { RelationsView } from './relations'
import { Numeric } from './numeric'
import { Mapping } from './mapping'
import { Execution } from './execution'
import { TraceView } from './trace'
/** 按数据类型分配交互图表。 */
export function SpecialView() {
  const {
    cursor: { view: id },
  } = useReport()
  if (['A03', 'A07', 'A08', 'E03', 'E08'].includes(id)) return <TraceView />
  if (['C06', 'B08', 'E02', 'E07'].includes(id)) return <Mapping />
  if (['D01', 'D02', 'D03', 'D04'].includes(id)) return <Numeric />
  if (['B01', 'B07'].includes(id)) return <Files />
  if (id.startsWith('B')) return <RelationsView />
  if (id.startsWith('A')) return <Execution />
  return <Empty label="当前未注册此视图" />
}
