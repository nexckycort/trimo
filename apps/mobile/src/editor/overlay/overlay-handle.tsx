import {
  deleteOverlay,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  type Overlay,
  overlayEndUs,
  setTransformAt,
  type Transform,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, View } from 'react-native'
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useRotationGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler'
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { clamp } from '../timeline/geometry'
import { transformAt } from '../timeline/keyframes'
import { draggedCenter, usePreviewFrame } from '../use-preview-frame'

type Placement = Pick<Transform, 'x' | 'y' | 'scale' | 'rotation'>

export function OverlayHandle({
  playheadUs,
}: {
  playheadUs: SharedValue<number>
}) {
  const overlay = useEditor((state) =>
    state.history.present.overlays.find(
      (candidate) => candidate.id === state.selectedOverlayId
    )
  )
  const asset = useEditor((state) =>
    overlay ? state.history.present.assets[overlay.assetId] : undefined
  )
  const edit = useEditor((state) => state.edit)
  const selectOverlay = useEditor((state) => state.selectOverlay)
  if (!overlay) return null
  return (
    <OverlayBox
      key={overlay.id}
      overlay={overlay}
      aspect={asset && asset.width > 0 ? asset.height / asset.width : 1}
      playheadUs={playheadUs}
      onPlace={(placement) => {
        const timeUs = playheadUs.get()
        edit((current) =>
          setTransformAt(current, overlay.id, timeUs, placement)
        )
      }}
      onDelete={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        edit((current) => deleteOverlay(current, overlay.id))
        selectOverlay(null)
      }}
    />
  )
}

const CORNER = 26
const CORNER_SLOP = 18

const offsetFromCenter = (
  x: number,
  y: number,
  placement: Placement,
  size: { width: number; height: number }
) => {
  'worklet'
  return {
    x: x - placement.x * size.width,
    y: y - placement.y * size.height,
  }
}

const isOnCorner = (
  offset: { x: number; y: number },
  placement: Placement,
  size: { width: number; height: number },
  aspect: number
) => {
  'worklet'
  const halfWidth = (placement.scale * size.width) / 2
  const halfHeight = halfWidth * aspect
  const radians = (placement.rotation * Math.PI) / 180
  const cornerX = halfWidth * Math.cos(radians) - halfHeight * Math.sin(radians)
  const cornerY = halfWidth * Math.sin(radians) + halfHeight * Math.cos(radians)
  return (
    Math.hypot(offset.x - cornerX, offset.y - cornerY) <
    CORNER / 2 + CORNER_SLOP
  )
}

function OverlayBox({
  overlay,
  aspect,
  playheadUs,
  onPlace,
  onDelete,
}: {
  overlay: Overlay
  aspect: number
  playheadUs: SharedValue<number>
  onPlace: (placement: Placement) => void
  onDelete: () => void
}) {
  const { ref, frame, frameSize, onLayout } = usePreviewFrame()
  const transform = overlay.transform
  const live = useSharedValue<Placement>(transform)
  const holding = useSharedValue(false)
  const panBase = useSharedValue<Placement>(transform)
  const pinchBase = useSharedValue(transform.scale)
  const rotationBase = useSharedValue(transform.rotation)
  const cornerStart = useSharedValue<{ x: number; y: number } | null>(null)
  const activeGestures = useSharedValue(0)
  const startUs = overlay.startUs
  const endUs = overlayEndUs(overlay)

  useAnimatedReaction(
    () => playheadUs.get(),
    (timeUs, previous) => {
      if (timeUs !== previous && activeGestures.get() === 0) holding.set(false)
    },
    [overlay]
  )

  const current = (): Placement => {
    'worklet'
    return holding.get() ? live.get() : transformAt(overlay, playheadUs.get())
  }

  const begin = () => {
    'worklet'
    if (activeGestures.get() === 0) {
      live.set(current())
      holding.set(true)
    }
    activeGestures.set(activeGestures.get() + 1)
  }

  const end = () => {
    'worklet'
    activeGestures.set(activeGestures.get() - 1)
    if (activeGestures.get() === 0) scheduleOnRN(onPlace, live.get())
  }

  const pan = usePanGesture({
    onBegin: (event) => {
      const placement = current()
      const offset = offsetFromCenter(
        event.x,
        event.y,
        placement,
        frameSize.get()
      )
      cornerStart.set(
        isOnCorner(offset, placement, frameSize.get(), aspect) ? offset : null
      )
    },
    onActivate: () => {
      begin()
      panBase.set(live.get())
    },
    onUpdate: (event) => {
      const base = panBase.get()
      const corner = cornerStart.get()
      if (!corner) {
        live.set({
          ...live.get(),
          ...draggedCenter(
            base,
            event.translationX,
            event.translationY,
            frameSize.get()
          ),
        })
        return
      }
      const x = corner.x + event.translationX
      const y = corner.y + event.translationY
      live.set({
        ...live.get(),
        scale: clamp(
          (base.scale * Math.hypot(x, y)) /
            Math.max(1, Math.hypot(corner.x, corner.y)),
          MIN_OVERLAY_SCALE,
          MAX_OVERLAY_SCALE
        ),
        rotation:
          base.rotation +
          ((Math.atan2(y, x) - Math.atan2(corner.y, corner.x)) * 180) / Math.PI,
      })
    },
    onDeactivate: end,
  })

  const pinch = usePinchGesture({
    onActivate: () => {
      begin()
      pinchBase.set(live.get().scale)
    },
    onUpdate: (event) => {
      if (cornerStart.get()) return
      live.set({
        ...live.get(),
        scale: clamp(
          pinchBase.get() * event.scale,
          MIN_OVERLAY_SCALE,
          MAX_OVERLAY_SCALE
        ),
      })
    },
    onDeactivate: end,
  })

  const rotation = useRotationGesture({
    onActivate: () => {
      begin()
      rotationBase.set(live.get().rotation)
    },
    onUpdate: (event) => {
      if (cornerStart.get()) return
      live.set({
        ...live.get(),
        rotation: rotationBase.get() + (event.rotation * 180) / Math.PI,
      })
    },
    onDeactivate: end,
  })

  const gesture = useSimultaneousGestures(pan, pinch, rotation)

  const width = transform.scale * frame.width
  const height = width * aspect
  const committedScale = transform.scale

  const box = useAnimatedStyle(() => {
    const size = frameSize.get()
    const placement = current()
    const timeUs = playheadUs.get()
    return {
      opacity: timeUs >= startUs && timeUs < endUs ? 1 : 0.4,
      transform: [
        { translateX: placement.x * size.width - width / 2 },
        { translateY: placement.y * size.height - height / 2 },
        { rotate: `${placement.rotation}deg` },
        { scale: placement.scale / committedScale },
      ],
    }
  })

  const corner = useAnimatedStyle(() => ({
    transform: [{ scale: committedScale / current().scale }],
  }))

  return (
    <GestureDetector gesture={gesture}>
      <View ref={ref} style={styles.frame} onLayout={onLayout}>
        <Animated.View
          accessible
          accessibilityLabel={strings.overlay.move}
          style={[styles.box, { width, height }, box]}
        >
          <Animated.View style={[styles.corner, styles.topLeft, corner]}>
            <Pressable
              accessibilityRole='button'
              accessibilityLabel={strings.overlay.delete}
              hitSlop={8}
              onPress={onDelete}
              style={styles.cornerButton}
            >
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                size={14}
                tintColor='#000000'
              />
            </Pressable>
          </Animated.View>
          <Animated.View
            style={[styles.corner, styles.bottomRight, corner]}
            pointerEvents='none'
          >
            <SymbolView
              name={{
                ios: 'arrow.up.left.and.arrow.down.right',
                android: 'open_in_full',
                web: 'open_in_full',
              }}
              size={13}
              tintColor='#000000'
            />
          </Animated.View>
        </Animated.View>
      </View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill },
  box: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderRadius: CORNER / 2,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  cornerButton: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topLeft: { left: -CORNER / 2, top: -CORNER / 2 },
  bottomRight: { right: -CORNER / 2, bottom: -CORNER / 2 },
})
