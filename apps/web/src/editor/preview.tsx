import { useSelector } from '@tanstack/react-store'
import { type ReactNode, useEffect, useRef } from 'react'
import MusicIcon from '~icons/material-symbols/music-note'
import { strings } from '@/i18n/strings'
import { editorStore } from './editor-store'
import { mountPreview } from './preview-surface'
import { mountFullscreenStage } from './preview/fullscreen'
import { MissingMediaNotice } from './preview/missing-media-notice'
import { OptimizingNotice } from './preview/optimizing-notice'
import { SocialPreviewOverlay } from './social/social-preview-overlay'
import { SourceBar } from './source-bar'
import { sourceStore } from './source-monitor'
import { TransportBar } from './transport-bar'

export function Preview({ children }: { children?: ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const source = useSelector(sourceStore, (state) => state.assetId)
  const audioSource = useSelector(
    editorStore,
    (state) => state.history.present.assets[source ?? '']?.kind === 'audio'
  )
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
          <div className={source === null ? 'contents' : 'hidden'}>
            <SocialPreviewOverlay />
            {children}
            <MissingMediaNotice />
            <OptimizingNotice />
          </div>
          {source !== null && (
            <>
              <span
                data-testid='source-badge'
                className='absolute top-2 left-2 rounded bg-scrim px-2 py-0.5 text-xs text-media-foreground'
              >
                {strings.media.sourcePreview}
              </span>
              {audioSource && (
                <MusicIcon className='pointer-events-none absolute inset-0 m-auto size-16 text-media-foreground' />
              )}
            </>
          )}
        </div>
      </div>
      {source === null ? <TransportBar /> : <SourceBar assetId={source} />}
    </section>
  )
}
