import { useEffect, useRef, useState } from 'react'
import type { Review } from '../core/types'
import { Boundary } from './atoms'
import { PreviewScope } from './host'
import { viewPosition } from './options'
import { ViewBody } from './body'

/** 仅在卡片接近可见区域时挂载真实视图，按卡片宽度同比例显示，避免单独维护样图。 */
export function Miniature({ item, id, enter }: { item: Review; id: string; enter: () => void }) {
  const frame = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const node = frame.current!
    const scale = new ResizeObserver(([entry]) => {
      if (entry) node.style.setProperty('--preview-scale', String(entry.contentRect.width / 920))
    })
    const watch = new IntersectionObserver(([entry]) => setNear(!!entry?.isIntersecting), {
      root: node.closest('.workspace'),
      rootMargin: '180px',
    })
    scale.observe(node)
    watch.observe(node)
    return () => {
      scale.disconnect()
      watch.disconnect()
    }
  }, [])
  const position = viewPosition(item, id)
  return (
    <div className="miniature" ref={frame} data-shot={id} onClick={enter} aria-hidden="true">
      {near && (
        <div
          ref={(node) => {
            if (node) node.inert = true
          }}
          className="miniature-body"
          key={item.id}
        >
          <PreviewScope item={item} position={position}>
            <Boundary label="视图缩略图">
              <ViewBody />
            </Boundary>
          </PreviewScope>
        </div>
      )}
    </div>
  )
}
