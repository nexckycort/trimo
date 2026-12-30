import { type Asset, type Overlay, overlayEndUs } from '@trimo/core'
import { useEffect, useState } from 'react'
import { PixelRatio, StyleSheet } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useEditor } from '../editor-store'
import { usePreviewHandover } from '../preview-sync'
import { transformAt } from '../timeline/keyframes'
import { useTransformBox } from '../transform-box'
import { mirrorsExactly } from './lift'
import { useLift } from './lift-context'
import { useOverlayImage } from './use-overlay-image'

export function OverlayContent({
  overlay,
  asset,
}: {
  overlay: Overlay
  asset: Asset
}) {
  const exact = useEditor((state) =>
    mirrorsExactly(state.history.present, overlay)
  )
  const selected = useEditor((state) => state.selectedOverlayId === overlay.id)
  const box = useTransformBox()
  const handover = usePreviewHandover()
  const { lift, drop } = useLift()
  const [initialUs] = useState(() => box.playheadUs.get())
  const { image, refresh } = useOverlayImage(
    overlay,
    asset,
    initialUs,
    Math.round(Math.max(box.frame.width, box.frame.height) * PixelRatio.get())
  )
  const endUs = overlayEndUs(overlay)

  const current = () => {
    'worklet'
    if (!image) return false
    return image.atUs === null || image.atUs === box.playheadUs.get()
  }

  const lifted = () => {
    'worklet'
    return current() && (exact || box.activeGestures.get() > 0)
  }

  useAnimatedReaction(
    lifted,
    (next, previous) => {
      if (next === previous) return
      if (next) {
        handover.lifts.set(handover.lifts.get() + 1)
        if (selected) scheduleOnRN(lift, overlay.id)
        return
      }
      if (handover.settled.get() !== handover.lifts.get())
        scheduleOnRN(handover.release, handover.lifts.get())
      scheduleOnRN(drop, overlay.id)
    },
    [image, exact, selected, lift, drop]
  )

  useAnimatedReaction(
    () => box.touches.get(),
    (next, previous) => {
      if (refresh && previous !== null && next !== previous)
        scheduleOnRN(refresh, box.playheadUs.get())
    },
    [refresh]
  )

  useEffect(() => () => drop(overlay.id), [drop, overlay.id])

  const shown = useAnimatedStyle(() => {
    const timeUs = box.playheadUs.get()
    const inside = timeUs >= overlay.startUs && timeUs < endUs
    const handingOver =
      current() && handover.settled.get() !== handover.lifts.get()
    if (!(lifted() || handingOver) || (!inside && !box.holding.get()))
      return { opacity: 0 }
    return { opacity: transformAt(overlay, timeUs).opacity }
  })

  if (!image) return null

  return (
    <Animated.Image
      source={{ uri: image.uri }}
      fadeDuration={0}
      resizeMode='stretch'
      pointerEvents='none'
      style={[StyleSheet.absoluteFill, shown]}
    />
  )
}
