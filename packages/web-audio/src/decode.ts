import { openPcm } from './pcm.ts'
import { framesAt, sourceFrame, type AudioSpan } from './schedule.ts'
import { BLOCK_FRAMES, createStretch } from './stretch.ts'

export async function openSpan(
  span: AudioSpan,
  frame: number,
  rate: number,
  signal: AbortSignal,
  source: Blob | string = span.uri
) {
  const stretch = span.speed === 1 ? null : await createStretch(rate)
  const sourceAt = (position: number) => sourceFrame(span, position, rate)
  const first = Math.max(
    framesAt(span.inUs, rate),
    stretch?.inputStart(sourceAt(frame), span.speed) ?? sourceAt(frame)
  )
  const pcm = await openPcm(
    source,
    first,
    framesAt(span.outUs, rate),
    rate,
    signal
  )
  if (!pcm) return null
  const left = stretch?.left ?? new Float32Array(BLOCK_FRAMES)
  const right = stretch?.right ?? new Float32Array(BLOCK_FRAMES)
  let lastStart = Number.NEGATIVE_INFINITY

  return {
    close: pcm.close,
    async read(position: number, count: number) {
      if (!stretch) {
        await pcm.read(
          sourceAt(position),
          left.subarray(0, count),
          right.subarray(0, count)
        )
        return {
          left: left.subarray(0, count),
          right: right.subarray(0, count),
        }
      }
      const start = stretch.inputStart(sourceAt(position), span.speed)
      const overlap = Math.max(
        0,
        stretch.inputLeft.length - (start - lastStart)
      )
      if (overlap > 0) {
        stretch.inputLeft.copyWithin(0, start - lastStart)
        stretch.inputRight.copyWithin(0, start - lastStart)
      }
      await pcm.read(
        start + overlap,
        stretch.inputLeft.subarray(overlap),
        stretch.inputRight.subarray(overlap)
      )
      stretch.process(count, span.speed)
      lastStart = start
      return { left: left.subarray(0, count), right: right.subarray(0, count) }
    },
  }
}
