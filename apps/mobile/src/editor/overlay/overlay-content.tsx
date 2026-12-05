import { type Asset, type Overlay, overlayEndUs } from '@trimo/core'
import { useEffect, useState } from 'react'
import { PixelRatio, StyleSheet } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useEditor } from '../editor-store'
import { transformAt } from '../timeline/keyframes'
import { useTransformBox } from '../transform-box'
import { mirrorsExactly } from './lift'
import { liftOverlay } from './lift-store'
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
  const box = useTransformBox()
  const [initialUs] = useState(() => box.playheadUs.get())
  const { image, refresh } = useOverlayImage(
    overlay,
    asset,
    initialUs,
    Math.round(Math.max(box.frame.width, box.frame.height) * PixelRatio.get())
  )
  const endUs = overlayEndUs(overlay)

  const lifted = () => {
    'worklet'
    if (!image) return false
    if (image.atUs !== null && image.atUs !== box.playheadUs.get()) return false
    return exact || box.activeGestures.get() > 0
  }

  useAnimatedReaction(
    lifted,
    (next, previous) => {
      if (next !== previous) scheduleOnRN(liftOverlay, next ? overlay.id : null)
    },
    [image, exact]
  )

  useAnimatedReaction(
    () => box.touches.get(),
    (next, previous) => {
      if (refresh && previous !== null && next !== previous)
        scheduleOnRN(refresh, box.playheadUs.get())
    },
    [refresh]
  )

  useEffect(() => () => liftOverlay(null), [])

  const shown = useAnimatedStyle(() => {
    const timeUs = box.playheadUs.get()
    const inside = timeUs >= overlay.startUs && timeUs < endUs
    if (!lifted() || (!inside && !box.holding.get())) return { opacity: 0 }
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
