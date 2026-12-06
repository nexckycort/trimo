import {
  clipDurationUs,
  type Easing,
  KEYFRAME_SNAP_US,
  keyframeAt,
  type KeyframeTarget,
  layoutClips,
  overlayEndUs,
} from '@trimo/core'
import type { ToolState } from '../tools/types'

export type KeyframeItem = {
  startUs: number
  endUs: number
  keyframes: readonly { offsetUs: number; easing: Easing }[]
}

export type KeyframeSubject = { target: KeyframeTarget; item: KeyframeItem }

export const keyframeSubjectOf = (state: ToolState): KeyframeSubject | null => {
  const selection = state.selection
  if (selection?.scope === 'overlay') {
    const overlay = state.project.overlays.find(
      (candidate) => candidate.id === selection.id
    )
    return overlay
      ? {
          target: { kind: 'overlay', id: overlay.id },
          item: { ...overlay, endUs: overlayEndUs(overlay) },
        }
      : null
  }
  if (selection?.scope === 'text') {
    const text = state.project.texts.find(
      (candidate) => candidate.id === selection.id
    )
    return text ? { target: { kind: 'text', id: text.id }, item: text } : null
  }
  if (selection?.scope !== 'clip') return null
  const clip = layoutClips(state.project.clips).find(
    (candidate) => candidate.id === selection.id
  )
  return clip
    ? {
        target: { kind: 'clip', id: clip.id },
        item: {
          startUs: clip.startUs,
          endUs: clip.startUs + clipDurationUs(clip),
          keyframes: clip.keyframes,
        },
      }
    : null
}

export type KeyframeStatus = 'unavailable' | 'add' | 'remove'

export const keyframeStatus = (
  item: KeyframeItem | null,
  timeUs: number
): KeyframeStatus => {
  if (!item || timeUs < item.startUs || timeUs > item.endUs)
    return 'unavailable'
  return keyframeAt(item, timeUs) ? 'remove' : 'add'
}

export const keyframeTimeNear = (item: KeyframeItem | null, timeUs: number) => {
  if (!item) return null
  const keyframe = keyframeAt(item, timeUs, KEYFRAME_SNAP_US)
  return keyframe ? item.startUs + keyframe.offsetUs : null
}

export const hasKeyframes = (state: ToolState) =>
  (keyframeSubjectOf(state)?.item.keyframes.length ?? 0) > 1
