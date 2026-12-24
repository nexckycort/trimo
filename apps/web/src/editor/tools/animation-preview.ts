import {
  onPlayhead,
  pausePlayback,
  play,
  seekPlayback,
  transportGeneration,
} from '../playback'

const LEAD_US = 300_000
const LOOP_US = 2_500_000

type Span = { startUs: number; endUs: number }
type Windows = { inUs: number; outUs: number }

export const animationPreviewRange = (
  span: Span,
  windows: Windows,
  phase: 'in' | 'out' | 'loop'
) => {
  if (phase === 'in')
    return {
      fromUs: span.startUs,
      toUs: Math.min(span.endUs, span.startUs + windows.inUs + LEAD_US),
    }
  if (phase === 'out')
    return {
      fromUs: Math.max(span.startUs, span.endUs - windows.outUs - LEAD_US),
      toUs: span.endUs,
    }
  const fromUs = span.startUs + windows.inUs
  return {
    fromUs,
    toUs: Math.min(
      Math.max(fromUs, span.endUs - windows.outUs),
      fromUs + LOOP_US
    ),
  }
}

const watching = { stop: () => {} }

export const previewAnimation = (range: { fromUs: number; toUs: number }) => {
  watching.stop()
  seekPlayback(range.fromUs)
  play()
  const generation = transportGeneration()
  watching.stop = onPlayhead((timeUs) => {
    const superseded = transportGeneration() !== generation
    if (!superseded && timeUs < range.toUs) return
    queueMicrotask(() => {
      watching.stop()
      if (transportGeneration() === generation) pausePlayback()
    })
  })
}
