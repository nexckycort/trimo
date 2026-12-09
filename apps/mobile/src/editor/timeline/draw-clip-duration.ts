import type { SkCanvas } from '@shopify/react-native-skia'
import type { PlacedClip } from '@trimo/core'
import { MIN_TOUCH, space } from '@/components/ui/tokens'
import {
  CLIP_GAP,
  TRACK_TOP,
  type TrimShift,
  trimShiftUs,
  usToPx,
} from './geometry'
import { LABEL_SIZE, type TimelinePaints } from './timeline-paints'

export const drawClipDuration = (
  canvas: SkCanvas,
  frame: {
    width: number
    viewUs: number
    pxPerSecond: number
    clips: PlacedClip[]
    selectedIndex: number
    trim: TrimShift
    paints: TimelinePaints
    durationLabel: { text: string; width: number }
  }
) => {
  'worklet'
  const clip = frame.clips[frame.selectedIndex]
  if (!clip) return
  const startUs =
    clip.startUs + trimShiftUs(frame.trim, frame.selectedIndex, 'start')
  const endUs = clip.endUs + trimShiftUs(frame.trim, frame.selectedIndex, 'end')
  const left =
    Math.max(
      MIN_TOUCH + space.sm,
      frame.width / 2 + usToPx(startUs - frame.viewUs, frame.pxPerSecond)
    ) + 6
  const right =
    Math.min(
      frame.width,
      frame.width / 2 +
        usToPx(endUs - frame.viewUs, frame.pxPerSecond) -
        CLIP_GAP
    ) - 6
  const width = frame.durationLabel.width
  if (right - left < width) return
  frame.paints.rect.setXYWH(left, TRACK_TOP + 4, width, LABEL_SIZE + 6)
  canvas.drawRRect(frame.paints.handleShape, frame.paints.durationShade)
  canvas.drawText(
    frame.durationLabel.text,
    left + 4,
    TRACK_TOP + 7 + LABEL_SIZE,
    frame.paints.durationLabel,
    frame.paints.labelFont
  )
}
