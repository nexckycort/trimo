import { MIN_TRANSITION_US, type PlacedClip } from '@trimo/core'

export const TRANSITION_BUTTON = 20

export const canHostTransition = (
  clips: readonly PlacedClip[],
  index: number
) => {
  'worklet'
  const clip = clips[index]
  const next = clips[index + 1]
  if (!clip || !next) return false
  return (
    Math.min(clip.endUs - clip.startUs, next.endUs - next.startUs) / 2 >=
    MIN_TRANSITION_US
  )
}

export const showsCut = (
  clips: readonly PlacedClip[],
  index: number,
  selectedClipIndex: number
) => {
  'worklet'
  return (
    canHostTransition(clips, index) &&
    index !== selectedClipIndex &&
    index + 1 !== selectedClipIndex
  )
}

export const cutCenterUs = (clips: readonly PlacedClip[], index: number) => {
  'worklet'
  return (clips[index]!.endUs + clips[index + 1]!.startUs) / 2
}

export const cutAt = (
  clips: readonly PlacedClip[],
  timeUs: number,
  toleranceUs: number,
  selectedClipIndex: number
) => {
  'worklet'
  return clips.findIndex(
    (_, index) =>
      showsCut(clips, index, selectedClipIndex) &&
      Math.abs(cutCenterUs(clips, index) - timeUs) <= toleranceUs
  )
}
