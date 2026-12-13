import { type ReactNode, useEffect, useRef } from 'react'
import { strings } from '@/i18n/strings'
import { mountPreview } from './preview-surface'
import { mountFullscreenStage } from './preview/fullscreen'
import { MissingMediaNotice } from './preview/missing-media-notice'
import { SocialPreviewOverlay } from './social/social-preview-overlay'
import { TransportBar } from './transport-bar'

export function Preview({ children }: { children?: ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  useEffect(() => mountPreview(hostRef.current!), [])
  useEffect(() => mountFullscreenStage(sectionRef.current!), [])
  return (
    <section
      ref={sectionRef}
      aria-label={strings.web.preview}
      className='flex h-full min-h-0 flex-col bg-background'
    >
      <div className='min-h-0 flex-1 p-4'>
        <div className='relative size-full'>
          <div
            ref={hostRef}
            className='flex size-full items-center justify-center overflow-hidden'
          />
          <SocialPreviewOverlay />
          {children}
          <MissingMediaNotice />
        </div>
      </div>
      <TransportBar />
    </section>
  )
}
