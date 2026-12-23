import { advanceScroll, type RecorderPreferences } from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { useRecorderSettings } from './recorder-settings'

const LINE_HEIGHT = 1.35

export function Teleprompter({
  recording,
  take,
}: {
  recording: boolean
  take: number
}) {
  const prompter = useRecorderSettings().prompter
  if (!prompter.visible) return null
  if (prompter.script.trim() === '')
    return (
      <p className='absolute inset-x-3 top-3 grid h-[30%] place-items-center rounded-md bg-media-scrim p-3 text-center text-media-muted-foreground'>
        {strings.webRecorder.emptyScript}
      </p>
    )
  return (
    <ScrollingScript
      key={take}
      prompter={prompter}
      recording={recording}
      className='bg-media-scrim'
    />
  )
}

export function ScrollingScript({
  prompter,
  recording,
  className,
}: {
  prompter: Omit<RecorderPreferences['prompter'], 'visible'>
  recording: boolean
  className: string
}) {
  const [held, setHeld] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  const offset = useRef(0)
  const running = recording && !held
  const lineHeight = Math.round(prompter.fontSize * LINE_HEIGHT)

  useEffect(() => {
    const node = content.current
    if (!running || !node) return undefined
    const distance = Math.max(0, node.offsetHeight - lineHeight)
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      offset.current = advanceScroll(
        offset.current,
        now - last,
        prompter.speed,
        distance
      )
      last = now
      node.style.transform = `translateY(${-offset.current}px)`
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [running, prompter.speed, lineHeight])

  return (
    <button
      type='button'
      aria-label={strings.recorder.teleprompter}
      title={strings.webRecorder.prompterHint}
      onClick={() => setHeld(!held)}
      className={cn(
        'absolute inset-x-3 top-3 h-[30%] cursor-pointer overflow-hidden rounded-md px-4 pt-3 text-center text-media-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        className
      )}
    >
      <span className={cn('block', prompter.mirror && '-scale-x-100')}>
        <span
          ref={content}
          style={{ fontSize: prompter.fontSize, lineHeight: `${lineHeight}px` }}
          className='block font-semibold whitespace-pre-wrap'
        >
          {prompter.script}
        </span>
      </span>
    </button>
  )
}
