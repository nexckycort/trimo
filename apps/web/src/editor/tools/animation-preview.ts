import { pausePlayback, play, playheadUs, seekPlayback } from '../playback'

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

const timer = { id: undefined as ReturnType<typeof setTimeout> | undefined }

export const previewAnimation = (range: { fromUs: number; toUs: number }) => {
  clearTimeout(timer.id)
  pausePlayback()
  seekPlayback(range.fromUs)
  play()
  timer.id = setTimeout(
    () => {
      if (Math.abs(playheadUs() - range.toUs) < LEAD_US) pausePlayback()
    },
    (range.toUs - range.fromUs) / 1000
  )
}
