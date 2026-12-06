import { useEffect, useRef } from 'react'
import { strings } from '@/i18n/strings'
import { CropBox } from './framing/crop-box'
import { mountPreview } from './preview-surface'
import { TransformBox } from './preview/transform-box'
import { SocialPreviewOverlay } from './social/social-preview-overlay'
import { TransportBar } from './transport-bar'

export function Preview() {
  const hostRef = useRef<HTMLDivElement>(null)
  useEffect(() => mountPreview(hostRef.current!), [])
  return (
    <section
      aria-label={strings.web.preview}
      className='flex h-full min-h-0 flex-col'
    >
      <div className='min-h-0 flex-1 p-4'>
        <div className='relative size-full'>
          <div
            ref={hostRef}
            className='flex size-full items-center justify-center overflow-hidden'
          />
          <SocialPreviewOverlay />
          <TransformBox />
          <CropBox />
        </div>
      </div>
      <TransportBar />
    </section>
  )
}
