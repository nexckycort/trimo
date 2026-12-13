import { pausePlayback, play, playheadUs, seekPlayback } from '../playback'

const LEAD_US = 300_000

type Span = { startUs: number; endUs: number }
type Windows = { inUs: number; outUs: number }

export const animationPreviewRange = (
  span: Span,
  windows: Windows,
  phase: 'in' | 'out'
) =>
  phase === 'in'
    ? {
        fromUs: span.startUs,
        toUs: Math.min(span.endUs, span.startUs + windows.inUs + LEAD_US),
      }
    : {
        fromUs: Math.max(span.startUs, span.endUs - windows.outUs - LEAD_US),
        toUs: span.endUs,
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
