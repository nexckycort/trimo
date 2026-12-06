import { useEffect, useRef } from 'react'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { mountCropBox } from './crop-controller'
import { useCroppingClipId } from './crop-store'

export function CropBox() {
  const clipId = useCroppingClipId()
  if (!clipId) return null
  return <CropFrame key={clipId} />
}

const CORNERS = [
  '-top-px -left-px border-t-4 border-l-4',
  '-top-px -right-px border-t-4 border-r-4',
  '-bottom-px -left-px border-b-4 border-l-4',
  '-right-px -bottom-px border-r-4 border-b-4',
]

function CropFrame() {
  const root = useRef<HTMLDivElement>(null)
  const window = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!root.current || !window.current) return undefined
    return mountCropBox({ root: root.current, window: window.current })
  }, [])

  return (
    <div
      ref={root}
      role='application'
      tabIndex={0}
      aria-label={strings.framing.cropArea}
      className='absolute inset-0 touch-none overflow-hidden outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50'
    >
      <div
        ref={window}
        hidden
        data-testid='crop-box'
        className='pointer-events-none absolute top-0 left-0 border-[1.5px] border-media-foreground shadow-[0_0_0_100vmax] shadow-media-dim'
      >
        {CORNERS.map((corner) => (
          <span
            key={corner}
            className={cn(
              'absolute size-[18px] border-media-foreground',
              corner
            )}
          />
        ))}
      </div>
    </div>
  )
}
