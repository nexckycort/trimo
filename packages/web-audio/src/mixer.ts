import type { PcmRing } from './ring.ts'
import type { AudioSpan } from './schedule.ts'

export function gainAt(span: AudioSpan, frame: number) {
  const fromStart = frame - span.start
  const toEnd = span.end - frame - 1
  return (
    span.gain *
    (fromStart < span.fadeIn ? fromStart / span.fadeIn : 1) *
    (toEnd < span.fadeOut ? toEnd / span.fadeOut : 1) *
    (fromStart < span.crossIn ? fromStart / span.crossIn : 1) *
    (toEnd < span.crossOut ? (toEnd + 1) / span.crossOut : 1)
  )
}

export function softLimit(sample: number) {
  const excess = Math.abs(sample) - 0.8
  return excess > 0
    ? Math.sign(sample) * (0.8 + excess / (1 + 5 * excess))
    : sample
}

export type Mixer = {
  reset(frames: number): void
  add(
    ring: PcmRing,
    span: AudioSpan,
    first: number,
    last: number,
    offset: number
  ): void
  output(left: Float32Array, right: Float32Array): void
}

export function tsMixer(maxFrames: number): Mixer {
  const left = new Float32Array(maxFrames)
  const right = new Float32Array(maxFrames)
  return {
    reset(frames) {
      left.fill(0, 0, frames)
      right.fill(0, 0, frames)
    },
    add(ring, span, first, last, offset) {
      for (let frame = first; frame < last; frame++) {
        const gain = gainAt(span, frame)
        const i = frame - offset
        left[i] = (left[i] ?? 0) + (ring.left[frame & ring.mask] ?? 0) * gain
        right[i] = (right[i] ?? 0) + (ring.right[frame & ring.mask] ?? 0) * gain
      }
    },
    output(outLeft, outRight) {
      for (let i = 0; i < outLeft.length; i++) {
        outLeft[i] = softLimit(left[i] ?? 0)
        outRight[i] = softLimit(right[i] ?? 0)
      }
    },
  }
}
