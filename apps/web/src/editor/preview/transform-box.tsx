import { useEffect, useRef } from 'react'
import { strings } from '@/i18n/strings'
import { mountTransformBox } from './transform-controller'

export function TransformBox() {
  const root = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const guideX = useRef<HTMLDivElement>(null)
  const guideY = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (
      !root.current ||
      !frame.current ||
      !box.current ||
      !guideX.current ||
      !guideY.current
    )
      return undefined
    return mountTransformBox({
      root: root.current,
      frame: frame.current,
      box: box.current,
      guideX: guideX.current,
      guideY: guideY.current,
    })
  }, [])

  return (
    <div
      ref={root}
      role='application'
      tabIndex={0}
      aria-label={strings.webVisual.previewEditor}
      className='absolute inset-0 touch-none outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50'
    >
      <div ref={frame} className='pointer-events-none absolute'>
        <div
          ref={guideX}
          className='absolute inset-y-0 left-1/2 w-px bg-media-guide opacity-0'
        />
        <div
          ref={guideY}
          className='absolute inset-x-0 top-1/2 h-px bg-media-guide opacity-0'
        />
        <div
          ref={box}
          hidden
          data-testid='transform-box'
          className='absolute top-0 left-0 border-[1.5px] border-media-foreground shadow-[0_0_0_1px] shadow-media-handle-shadow'
        >
          <span className='absolute -right-2 -bottom-2 size-4 rounded-full bg-media-foreground shadow-[0_1px_3px] shadow-media-handle-shadow' />
        </div>
      </div>
    </div>
  )
}
