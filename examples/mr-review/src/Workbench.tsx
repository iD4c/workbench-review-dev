import { HostProvider, useHost } from './ui/host'
import type { WorkbenchProps } from './ui/host'
import { Shell } from './ui/shell'
import { Findings } from './ui/findings'
import { Library, Queue } from './ui/library'
import { Notes } from './ui/notes'
import { Labels } from './ui/labels'
import { Gallery } from './ui/gallery'
import { Detail } from './ui/detail'
import { Dialogs } from './ui/dialogs'

/** 让资料库、详情、图表和批注共享同一套导航与外观。 */
function Pages() {
  const { route, active } = useHost()
  return (
    <Shell dialogs={<Dialogs />}>
      {route.page === 'detail' && active ? (
        <Detail key={active.id} />
      ) : route.page === 'findings' ? (
        <Findings />
      ) : route.page === 'labels' ? (
        <Labels />
      ) : route.page === 'queue' ? (
        <Queue />
      ) : route.page === 'notes' ? (
        <Notes />
      ) : route.page === 'gallery' ? (
        <Gallery />
      ) : (
        <Library />
      )}
    </Shell>
  )
}
/** 可独立嵌入的工作台，业务数据和扩展完全由宿主提供。 */
export function ReviewWorkbench(props: WorkbenchProps) {
  return (
    <HostProvider {...props}>
      <Pages />
    </HostProvider>
  )
}
