import { clipDurationUs, type KeyframeTarget, overlayEndUs } from '@trimo/core'
import { useSelectedClipStartUs } from '../framing/use-placed-clip'
import {
  useSelectedOverlay,
  useSelectedText,
  useSelectedClip,
} from '../tools/tool-context'

export const useKeyframeSubject = () => {
  const overlay = useSelectedOverlay()
  const text = useSelectedText()
  const clip = useSelectedClip()
  const clipStartUs = useSelectedClipStartUs()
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
