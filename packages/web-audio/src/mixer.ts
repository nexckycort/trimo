import type { CleanupChain } from './cleanup/chain.ts'
import { duckGains } from './cleanup/duck.ts'
import type { PcmRing } from './ring.ts'
import type { AudioSpan } from './schedule.ts'

export function gainAt(span: AudioSpan, frame: number) {
  const fromStart = frame - span.start
  const toEnd = span.end - frame - 1
  const fadeIn = Math.max(span.fadeIn, span.crossIn)
  const fadeOut = Math.max(span.fadeOut, span.crossOut)
  const outgoing = span.crossOut >= span.fadeOut ? toEnd + 1 : toEnd
  return (
    span.gain *
    (fromStart < fadeIn ? fromStart / fadeIn : 1) *
    (outgoing < fadeOut ? outgoing / fadeOut : 1)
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
    offset: number,
    chain?: CleanupChain
  ): void
  output(left: Float32Array, right: Float32Array): void
}

export function tsMixer(maxFrames: number): Mixer {
  const left = new Float32Array(maxFrames)
  const right = new Float32Array(maxFrames)
  const sourceLeft = new Float32Array(maxFrames)
  const sourceRight = new Float32Array(maxFrames)
  const ducking = new Float32Array(maxFrames)
  return {
    reset(frames) {
      left.fill(0, 0, frames)
      right.fill(0, 0, frames)
    },
    add(ring, span, first, last, offset, chain) {
      const frames = last - first
      if (chain && frames > 0) {
        for (let i = 0; i < frames; i++) {
          sourceLeft[i] = ring.left[(first + i) & ring.mask] ?? 0
          sourceRight[i] = ring.right[(first + i) & ring.mask] ?? 0
        }
        chain.process(sourceLeft, sourceRight, frames)
      }
      const duck = span.cleanup?.duck
      if (duck && frames > 0) duckGains(duck, first, last, ducking)
      for (let frame = first; frame < last; frame++) {
        const at = frame - first
        const gain = gainAt(span, frame) * (duck ? (ducking[at] ?? 1) : 1)
        const i = frame - offset
        left[i] =
          (left[i] ?? 0) +
          (chain
            ? (sourceLeft[at] ?? 0)
            : (ring.left[frame & ring.mask] ?? 0)) *
            gain
        right[i] =
          (right[i] ?? 0) +
          (chain
            ? (sourceRight[at] ?? 0)
            : (ring.right[frame & ring.mask] ?? 0)) *
            gain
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
