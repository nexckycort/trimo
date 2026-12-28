import type { EngineTimeline } from '@trimo/core'
import { createCleanupChain, hasCleanup } from './cleanup/chain.ts'
import { openSpan } from './decode.ts'
import { tsMixer } from './mixer.ts'
import { createRing, READ, WRITTEN, writeRing } from './ring.ts'
import { audioSchedule } from './schedule.ts'
import { BLOCK_FRAMES } from './stretch.ts'

export { audioSchedule, framesAt } from './schedule.ts'
export { BLOCK_FRAMES } from './stretch.ts'
export { applyGain, meterMix, normalizationGain } from './normalize.ts'

export function createOfflineMix(
  timeline: EngineTimeline,
  sources: Readonly<Record<string, Blob | string>>,
  rate: number,
  signal: AbortSignal
) {
  const spans = audioSchedule(timeline, rate)
  const mixer = tsMixer(BLOCK_FRAMES)
  const ring = createRing(BLOCK_FRAMES, 0)
  const active = new Map<
    (typeof spans)[number],
    NonNullable<Awaited<ReturnType<typeof openSpan>>>
  >()
  const chains = new Map<
    (typeof spans)[number],
    ReturnType<typeof createCleanupChain>
  >()
  const silentUris = new Set<string>()
  let nextSpan = 0

  return {
    async read(start: number, left: Float32Array, right: Float32Array) {
      signal.throwIfAborted()
      const end = start + left.length
      mixer.reset(left.length)
      while (nextSpan < spans.length && spans[nextSpan]!.start < end) {
        const span = spans[nextSpan++]!
        if (span.end <= start || silentUris.has(span.uri)) continue
        // oxlint-disable-next-line eslint/no-await-in-loop -- Open only the spans reached by this block.
        const reader = await openSpan(
          span,
          Math.max(start, span.start),
          rate,
          signal,
          sources[span.uri]
        )
        if (reader) active.set(span, reader)
        if (!reader) silentUris.add(span.uri)
      }
      for (const [span, reader] of active) {
        const first = Math.max(start, span.start)
        const last = Math.min(end, span.end)
        if (first < last) {
          // oxlint-disable-next-line eslint/no-await-in-loop -- Reuse the same scratch ring for each span.
          const pcm = await reader.read(first, last - first)
          Atomics.store(ring.state, READ, first)
          Atomics.store(ring.state, WRITTEN, first)
          writeRing(ring, first, pcm.left, pcm.right)
          const cleanup = span.cleanup
          if (cleanup && hasCleanup(cleanup) && !chains.has(span)) {
            const chain = createCleanupChain(rate)
            chain.configure(cleanup)
            chains.set(span, chain)
          }
          mixer.add(ring, span, first, last, start, chains.get(span))
        }
        if (span.end <= end) {
          reader.close()
          active.delete(span)
          chains.delete(span)
        }
      }
      mixer.output(left, right)
    },
    close() {
      for (const reader of active.values()) reader.close()
      active.clear()
      chains.clear()
    },
  }
}
