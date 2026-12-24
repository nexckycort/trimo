import { useEffect, useRef } from 'react'
import BlurOnIcon from '~icons/material-symbols/blur-on'
import RotateRightIcon from '~icons/material-symbols/rotate-right'
import SwapHorizIcon from '~icons/material-symbols/swap-horiz'
import SwapVertIcon from '~icons/material-symbols/swap-vert'
import { strings } from '@/i18n/strings'
import { MASK_HANDLES } from './mask-box-math'
import { mountMaskBox } from './mask-controller'
import { useMaskingId } from './mask-store'

export function MaskBox() {
  const id = useMaskingId()
  if (!id) return null
  return <MaskFrame key={id} />
}

const HANDLE_ICONS = {
  width: SwapHorizIcon,
  height: SwapVertIcon,
  feather: BlurOnIcon,
  rotate: RotateRightIcon,
}

function MaskFrame() {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => (root.current ? mountMaskBox(root.current) : undefined), [])

  return (
    <div
      ref={root}
      role='application'
      tabIndex={0}
      aria-label={strings.webVisual.maskArea}
      className='absolute inset-0 touch-none overflow-hidden outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50'
    >
      <svg
        aria-hidden
        className='pointer-events-none absolute inset-0 size-full fill-none'
      >
        <path
          data-outline
          className='stroke-media-handle-shadow'
          strokeWidth={3}
        />
        <path
          data-outline
          className='stroke-media-foreground'
          strokeWidth={1.5}
        />
      </svg>
      {MASK_HANDLES.map((handle) => {
        const Icon = HANDLE_ICONS[handle]
        return (
          <span
            key={handle}
            hidden
            data-handle={handle}
            data-testid={`mask-${handle}`}
            className='pointer-events-none absolute -top-2.5 -left-2.5 grid size-5 place-items-center rounded-full bg-media-foreground text-media-inverse shadow-[0_1px_3px] shadow-media-handle-shadow [&[hidden]]:hidden'
          >
            <Icon className='size-3.5' />
          </span>
        )
      })}
    </div>
  )
}
