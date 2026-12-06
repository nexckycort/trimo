import { MIN_TRANSITION_US, type PlacedClip } from '@trimo/core'
import { TRACK_HEIGHT, TRACK_TOP } from './metrics'
import { usToX, type View } from './view'

export const CUT_BUTTON = 20
const CUT_SLOP = 4

export const showsCut = (
  clips: readonly PlacedClip[],
  index: number,
  selectedClipIndex: number
) => {
  const clip = clips[index]
  const next = clips[index + 1]
  return (
    clip !== undefined &&
    next !== undefined &&
    Math.min(clip.endUs - clip.startUs, next.endUs - next.startUs) / 2 >=
      MIN_TRANSITION_US &&
    index !== selectedClipIndex &&
    index + 1 !== selectedClipIndex
  )
}

export const cutCenterUs = (clips: readonly PlacedClip[], index: number) =>
  (clips[index]!.endUs + clips[index + 1]!.startUs) / 2

export const cutAt = (
  clips: readonly PlacedClip[],
  view: View,
  x: number,
  contentY: number,
  selectedClipIndex: number
) => {
  const reach = CUT_BUTTON / 2 + CUT_SLOP
  if (Math.abs(contentY - (TRACK_TOP + TRACK_HEIGHT / 2)) > reach) return -1
  return clips.findIndex(
    (_, index) =>
      showsCut(clips, index, selectedClipIndex) &&
      Math.abs(usToX(cutCenterUs(clips, index), view) - x) <= reach
  )
}
