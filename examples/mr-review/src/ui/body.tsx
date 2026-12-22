import { Button, Empty } from './atoms'
import { useHost, useReport, useSelection } from './host'
import { Findings } from './findings'
import { available, extraOf, labOf } from './options'
import { Compare, Inspect } from '../views/compare'
import { Matrix, ValuesTable } from '../views/matrix'
import { Evidence, Patch, SourceView } from '../views/code'
import { Distribution } from '../views/distribution'
import { SpecialView } from '../views/special'
import { Structure } from '../views/structure'

/** 项目自定义组件只在适用的实际场景下挂载。 */
function ExtensionPage({ id }: { id: string }) {
  const ctx = useSelection(),
    { extensions } = useHost()
  const Page = extraOf(ctx.review, extensions).find((v) => v.id === id)?.render ?? labOf(ctx.review, extensions)
  return Page ? <Page {...ctx} /> : <Empty label="这份报告没有注册该业务组件" />
}
/** 视图路由仅通过声明的能力打开页面，纯 Git 初稿也有完整的补丁与证据页。 */
export function ViewBody() {
  const { review: r, cursor: c, extensions, page, select } = useReport()
  const id = c.view
  const custom = extraOf(r, extensions).find((v) => v.id === id)
  if (custom && r.scenes.length) return <ExtensionPage id={id} />
  if (id === 'findings') return <Findings review={r} />
  if (id === 'evidence') return <Evidence />
  if (id === 'structure' && r.structure) return <Structure data={r.structure} />
  if (id === 'compare' && r.scenes.length) return <Compare />
  if (!available(r, extensions).some((v) => v.id === id))
    return (
      <Empty label="当前记录缺少这张图所需的材料">
        <div className="row">
          <Button kind="border" onClick={() => select({ view: 'evidence' })}>
            已有证据
          </Button>
          <Button kind="solid" onClick={() => page('gallery')}>
            查看其他样例
          </Button>
        </div>
      </Empty>
    )
  switch (id) {
    case 'C01':
      return <Compare fixedMode="versions" />
    case 'C02':
      return <Patch />
    case 'C03':
      return <Compare fixedMode="all" />
    case 'C04':
      return <Compare fixedMode="expected" />
    case 'C05':
      return <SourceView />
    case 'C07':
      return <Matrix />
    case 'D05':
    case 'D06':
    case 'D07':
    case 'D08':
      return <Distribution />
    case 'C08':
      return <ValuesTable decision />
    case 'C09':
      return <Compare fixedMode="moments" />
    case 'B09':
      return <Inspect />
    case 'B10':
      return <ValuesTable />
    case 'E01':
    case 'E04':
    case 'E05':
    case 'E06':
      return <ExtensionPage id={id} />
    default:
      return <SpecialView />
  }
}
