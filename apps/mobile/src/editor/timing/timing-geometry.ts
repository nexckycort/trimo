import type { Clip, PlacedClip } from '@trimo/core'

export type ClipReorder = {
  clipId: string
  index: number
  toIndex: number
  offsetUs: number
}

export const IDLE_REORDER: ClipReorder = {
  clipId: '',
  index: -1,
  toIndex: -1,
  offsetUs: 0,
}

export const liftedIndex = (
  reorder: ClipReorder,
  clips: readonly PlacedClip[]
) => {
  'worklet'
  return clips[reorder.index]?.id === reorder.clipId ? reorder.index : -1
}

export const clipSourceUs = (clip: Clip, offsetUs: number) => {
  'worklet'
  const sourceOffsetUs = offsetUs * clip.speed
  return clip.reversed
    ? clip.outUs - sourceOffsetUs
    : clip.inUs + sourceOffsetUs
}

export const clipIndexAt = (clips: readonly PlacedClip[], timeUs: number) => {
  'worklet'
  return clips.findIndex(
    (clip) => timeUs >= clip.startUs && timeUs < clip.endUs
  )
}

export const reorderTarget = (
  clips: readonly PlacedClip[],
  index: number,
  offsetUs: number
) => {
  'worklet'
  const lifted = clips[index]
  if (!lifted) return index
  const spanUs = lifted.endUs - lifted.startUs
  const leftUs = lifted.startUs + offsetUs
  return clips.reduce((target, clip, other) => {
    if (other === index) return target
    const shiftUs = other > index ? spanUs : 0
    const middleUs = (clip.startUs + clip.endUs) / 2 - shiftUs
    return middleUs < leftUs ? target + 1 : target
  }, 0)
}

export const reorderShiftUs = (
  reorder: ClipReorder,
  clips: readonly PlacedClip[],
  index: number
) => {
  'worklet'
  const lifted = clips[liftedIndex(reorder, clips)]
  if (!lifted) return 0
  if (index === reorder.index) return reorder.offsetUs
  const spanUs = lifted.endUs - lifted.startUs
  if (index > reorder.index && index <= reorder.toIndex) return -spanUs
  if (index < reorder.index && index >= reorder.toIndex) return spanUs
  return 0
}
