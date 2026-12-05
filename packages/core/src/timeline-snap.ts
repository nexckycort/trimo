import type { PlacedClip, TrimEdge } from './timeline.ts'

export type DragMode = 'move' | TrimEdge

export const snapDeltaUs = (
  deltaUs: number,
  mode: DragMode,
  startUs: number,
  endUs: number,
  targetsUs: readonly number[],
  thresholdUs: number
) => {
  const shiftUs = targetsUs.reduce((bestUs, targetUs) => {
    const fromStartUs = mode === 'end' ? Infinity : targetUs - startUs - deltaUs
    const fromEndUs = mode === 'start' ? Infinity : targetUs - endUs - deltaUs
    const candidateUs =
      Math.abs(fromStartUs) <= Math.abs(fromEndUs) ? fromStartUs : fromEndUs
    return Math.abs(candidateUs) < Math.abs(bestUs) ? candidateUs : bestUs
  }, Infinity)
  return Math.abs(shiftUs) <= thresholdUs ? deltaUs + shiftUs : deltaUs
}

export const nearestTargetUs = (
  timeUs: number,
  targetsUs: readonly number[],
  thresholdUs: number
) => {
  const nearUs = targetsUs.reduce(
    (bestUs, targetUs) =>
      Math.abs(targetUs - timeUs) < Math.abs(bestUs - timeUs)
        ? targetUs
        : bestUs,
    Infinity
  )
  return Math.abs(nearUs - timeUs) <= thresholdUs ? nearUs : null
}

export type ClipReorder = { index: number; toIndex: number; offsetUs: number }

export const reorderTarget = (
  clips: readonly PlacedClip[],
  index: number,
  offsetUs: number
) => {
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
  const lifted = clips[reorder.index]
  if (!lifted) return 0
  if (index === reorder.index) return reorder.offsetUs
  const spanUs = lifted.endUs - lifted.startUs
  if (index > reorder.index && index <= reorder.toIndex) return -spanUs
  if (index < reorder.index && index >= reorder.toIndex) return spanUs
  return 0
}
