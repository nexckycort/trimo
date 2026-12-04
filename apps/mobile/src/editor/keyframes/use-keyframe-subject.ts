import {
  clipDurationUs,
  type KeyframeTarget,
  layoutClips,
  overlayEndUs,
} from '@trimo/core'
import { useEditor } from '../editor-store'

export const useKeyframeSubject = () => {
  const overlay = useEditor((state) =>
    state.history.present.overlays.find(
      (candidate) => candidate.id === state.selectedOverlayId
    )
  )
  const text = useEditor((state) =>
    state.history.present.texts.find(
      (candidate) => candidate.id === state.selectedTextId
    )
  )
  const clip = useEditor((state) =>
    state.history.present.clips.find(
      (candidate) => candidate.id === state.selectedClipId
    )
  )
  const clipStartUs = useEditor(
    (state) =>
      layoutClips(state.history.present.clips).find(
        (candidate) => candidate.id === state.selectedClipId
      )?.startUs ?? 0
  )
  if (overlay)
    return {
      target: { kind: 'overlay', id: overlay.id } satisfies KeyframeTarget,
      item: { ...overlay, endUs: overlayEndUs(overlay) },
    }
  if (text)
    return {
      target: { kind: 'text', id: text.id } satisfies KeyframeTarget,
      item: text,
    }
  if (clip)
    return {
      target: { kind: 'clip', id: clip.id } satisfies KeyframeTarget,
      item: {
        startUs: clipStartUs,
        endUs: clipStartUs + clipDurationUs(clip),
        keyframes: clip.keyframes,
      },
    }
  return null
}
