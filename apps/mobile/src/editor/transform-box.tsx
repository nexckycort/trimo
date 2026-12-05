import type { Transform } from '@trimo/core'
import { SymbolView } from 'expo-symbols'
import { createContext, type ReactNode, use } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useRotationGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler'
import Animated, {
  type AnimatedStyle,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { media } from '@/constants/theme'
import { clamp } from './timeline/geometry'
import { draggedCenter, usePreviewFrame } from './use-preview-frame'

export type Placement = Pick<Transform, 'x' | 'y' | 'scale' | 'rotation'>

type Size = { width: number; height: number }

const CORNER = 26
const CORNER_SLOP = 18

type BoxContext = {
  corner: AnimatedStyle<ViewStyle>
  playheadUs: SharedValue<number>
  holding: SharedValue<boolean>
  activeGestures: SharedValue<number>
  touches: SharedValue<number>
  frame: Size
}

const TransformBoxContext = createContext<BoxContext | null>(null)

const offsetFromCenter = (
  x: number,
  y: number,
  placement: Placement,
  size: Size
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
  base: Size
) => {
  'worklet'
  const halfWidth = (placement.scale * base.width) / 2
  const halfHeight = (placement.scale * base.height) / 2
  const radians = (placement.rotation * Math.PI) / 180
  const cornerX = halfWidth * Math.cos(radians) - halfHeight * Math.sin(radians)
  const cornerY = halfWidth * Math.sin(radians) + halfHeight * Math.cos(radians)
  return (
    Math.hypot(offset.x - cornerX, offset.y - cornerY) <
    CORNER / 2 + CORNER_SLOP
  )
}

export function TransformBox({
  placementAt,
  committed,
  baseSize,
  startUs,
  endUs,
  minScale,
  maxScale,
  playheadUs,
  accessibilityLabel,
  onPlace,
  children,
}: {
  placementAt: (timeUs: number) => Placement
  committed: Placement
  baseSize: (frame: Size) => Size
  startUs: number
  endUs: number
  minScale: number
  maxScale: number
  playheadUs: SharedValue<number>
  accessibilityLabel: string
  onPlace: (placement: Placement) => void
  children?: ReactNode
}) {
  const { ref, frame, frameSize, onLayout } = usePreviewFrame()
  const live = useSharedValue<Placement>(committed)
  const holding = useSharedValue(false)
  const panBase = useSharedValue<Placement>(committed)
  const pinchBase = useSharedValue(committed.scale)
  const rotationBase = useSharedValue(committed.rotation)
  const cornerStart = useSharedValue<{ x: number; y: number } | null>(null)
  const activeGestures = useSharedValue(0)
  const touches = useSharedValue(0)

  useAnimatedReaction(
    () => playheadUs.get(),
    (timeUs, previous) => {
      if (timeUs !== previous && activeGestures.get() === 0) holding.set(false)
    },
    [placementAt]
  )

  const current = (): Placement => {
    'worklet'
    return holding.get() ? live.get() : placementAt(playheadUs.get())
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
      touches.set(touches.get() + 1)
      const placement = current()
      const size = frameSize.get()
      const offset = offsetFromCenter(event.x, event.y, placement, size)
      cornerStart.set(
        isOnCorner(offset, placement, baseSize(size)) ? offset : null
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
          minScale,
          maxScale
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
        scale: clamp(pinchBase.get() * event.scale, minScale, maxScale),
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

  const base = baseSize(frame)
  const width = committed.scale * base.width
  const height = committed.scale * base.height
  const committedScale = committed.scale

  const drawn = useDerivedValue(() =>
    holding.get() ? live.get() : placementAt(playheadUs.get())
  )

  const box = useAnimatedStyle(() => {
    const size = frameSize.get()
    const placement = drawn.get()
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
    transform: [{ scale: committedScale / drawn.get().scale }],
  }))

  return (
    <GestureDetector gesture={gesture}>
      <View ref={ref} style={styles.frame} onLayout={onLayout}>
        <Animated.View
          accessible
          accessibilityLabel={accessibilityLabel}
          style={[styles.box, { width, height }, box]}
        >
          <TransformBoxContext
            value={{
              corner,
              playheadUs,
              holding,
              activeGestures,
              touches,
              frame,
            }}
          >
            {children}
          </TransformBoxContext>
        </Animated.View>
      </View>
    </GestureDetector>
  )
}

export const useTransformBox = () => {
  const box = use(TransformBoxContext)
  if (!box) throw new Error('useTransformBox must be used inside TransformBox')
  return box
}

export function TransformBoxOutline() {
  const box = useTransformBox()
  return (
    <>
      <View pointerEvents='none' style={styles.border} />
      <Animated.View
        pointerEvents='none'
        style={[styles.corner, styles.bottomRight, box.corner]}
      >
        <SymbolView
          name={{
            ios: 'arrow.up.left.and.arrow.down.right',
            android: 'open_in_full',
            web: 'open_in_full',
          }}
          size={13}
          tintColor={media.inverse}
        />
      </Animated.View>
    </>
  )
}

export function TransformBoxCorner({ children }: { children: ReactNode }) {
  const box = useTransformBox()
  return (
    <Animated.View style={[styles.corner, styles.topLeft, box.corner]}>
      {children}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill },
  box: { position: 'absolute', left: 0, top: 0 },
  border: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1.5,
    borderColor: media.foreground,
  },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderRadius: CORNER / 2,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: media.foreground,
    boxShadow: `0 1px 3px ${media.handleShadow}`,
    zIndex: 1,
  },
  topLeft: { left: -CORNER / 2, top: -CORNER / 2 },
  bottomRight: { right: -CORNER / 2, bottom: -CORNER / 2 },
})
