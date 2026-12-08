import type { TransitionKind } from '@trimo/core'
import { useEffect, useRef } from 'react'
import { previewFlashFrames, previewFrames } from './preview-math'

const LOOP_MS = 1_800

export function TransitionPreview({ kind }: { kind: TransitionKind }) {
  const outgoing = useRef<HTMLSpanElement>(null)
  const incoming = useRef<HTMLSpanElement>(null)
  const flash = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (reducedMotion.matches) return undefined
    const animations: (Animation | undefined)[] = []
    const start = () =>
      animations.push(
        outgoing.current?.animate(previewFrames(kind, false), LOOP),
        incoming.current?.animate(previewFrames(kind, true), LOOP),
        flash.current?.animate(previewFlashFrames(kind), LOOP)
      )
    const scheduled = { timeout: 0 }
    const frame = requestAnimationFrame(() => {
      scheduled.timeout = window.setTimeout(start)
    })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(scheduled.timeout)
      animations.forEach((animation) => animation?.cancel())
    }
  }, [kind])

  return (
    <>
      <span ref={outgoing} className={`${TILE} bg-overlay-lane`}>
        <span className={MARK} />
      </span>
      <span
        ref={incoming}
        className={`${TILE} bg-primary opacity-0 ${kind === 'wipe' ? 'origin-left' : ''}`}
      >
        <span className={MARK} />
      </span>
      {kind === 'flash' && (
        <span ref={flash} className={`${TILE} bg-white opacity-0`} />
      )}
    </>
  )
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const LOOP = { duration: LOOP_MS, iterations: Infinity }

const TILE = 'absolute inset-0 flex items-center justify-center'

const MARK = 'size-2.5 rounded-full bg-primary-foreground/85'
