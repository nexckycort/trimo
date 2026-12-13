import type { Template } from '@trimo/core'
import { type KeyboardEvent, useId, useState } from 'react'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { AudioTab } from './audio-tab'
import { TextTab } from './text-tab'
import { VideoTab } from './video-tab'

const TABS = ['video', 'audio', 'text'] as const
type Tab = (typeof TABS)[number]

export function TemplateTabs({ template }: { template: Template | null }) {
  const [tab, setTab] = useState<Tab>('video')
  const id = useId()
  const onKeyDown = (event: KeyboardEvent) => {
    const step =
      event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]
    if (!next) return
    setTab(next)
    document.getElementById(`${id}-${next}-tab`)?.focus()
  }
  return (
    <aside
      aria-label={strings.webTemplates.tabs}
      className='flex w-80 shrink-0 flex-col border-l bg-card'
    >
      <div
        role='tablist'
        aria-label={strings.webTemplates.tabs}
        onKeyDown={onKeyDown}
        className='flex justify-center gap-1 border-b p-1'
      >
        {TABS.map((value) => (
          <button
            key={value}
            id={`${id}-${value}-tab`}
            type='button'
            role='tab'
            aria-selected={tab === value}
            aria-controls={`${id}-${value}-panel`}
            tabIndex={tab === value ? 0 : -1}
            onClick={() => setTab(value)}
            className={cn(
              'rounded-md px-4 py-1.5 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              tab === value && 'bg-accent text-accent-foreground'
            )}
          >
            {strings.templates[value]}
          </button>
        ))}
      </div>
      <div
        id={`${id}-${tab}-panel`}
        role='tabpanel'
        aria-labelledby={`${id}-${tab}-tab`}
        className='min-h-0 flex-1 overflow-y-auto p-4'
      >
        {tab === 'video' && <VideoTab />}
        {tab === 'audio' && <AudioTab template={template} />}
        {tab === 'text' && <TextTab />}
      </div>
    </aside>
  )
}
