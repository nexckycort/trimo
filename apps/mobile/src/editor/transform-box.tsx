import { media } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { createContext, type ReactNode, use, useEffect } from 'react'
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
import { StageInsetContext, stageHitSlop, stageInset } from './preview-stage'
import { AngleBadge, SnapGuideLines } from './snap-guides'
import { clamp } from './timeline/geometry'
import {
  CORNER,
  cornerBox,
  cornerDragged,
  cornerNudge,
  grabsCorner,
  NO_SNAP,
  newGuide,
  offsetFromCenter,
  type Placement,
  sameGuides,
  samePlacement,
  type SnapGuides,
  snappedCenter,
  squaredAngle,
} from './transform-geometry'
import { draggedCenter, usePreviewFrame } from './use-preview-frame'

type Size = { width: number; height: number }

type BoxContext = {
  topLeft: AnimatedStyle<ViewStyle>
  bottomRight: AnimatedStyle<ViewStyle>
  playheadUs: SharedValue<number>
  holding: SharedValue<boolean>
  activeGestures: SharedValue<number>
  touches: SharedValue<number>
  frame: Size
}

const TransformBoxContext = createContext<BoxContext | null>(null)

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
  const hitSlop = stageHitSlop(use(StageInsetContext))
  const live = useSharedValue<Placement>(committed)
  const holding = useSharedValue(false)
  const panBase = useSharedValue<Placement>(committed)
  const pinchBase = useSharedValue(committed.scale)
  const rotationBase = useSharedValue(committed.rotation)
  const cornerStart = useSharedValue<{ x: number; y: number } | null>(null)
  const activeGestures = useSharedValue(0)
  const touches = useSharedValue(0)
  const guides = useSharedValue<SnapGuides>(NO_SNAP)
  const turning = useSharedValue(false)
  const squared = useSharedValue(false)

  useAnimatedReaction(
    () => playheadUs.get(),
    (timeUs, previous) => {
      if (timeUs !== previous && activeGestures.get() === 0) holding.set(false)
    }
  )

  useAnimatedReaction(
    () => (holding.get() ? placementAt(playheadUs.get()) : null),
    (next, previous) => {
      if (!next || !previous || activeGestures.get() > 0) return
      if (!samePlacement(next, previous)) holding.set(false)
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
    hitSlop,
    onBegin: (event) => {
      touches.set(touches.get() + 1)
      const placement = current()
      const size = frameSize.get()
      const offset = offsetFromCenter(event.x, event.y, placement, size)
      cornerStart.set(
        grabsCorner(offset, cornerBox(placement, baseSize(size), size), {
          frame: size,
          inset: stageInset.get(),
        })
          ? offset
          : null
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
        const size = frameSize.get()
        const dragged = {
          ...live.get(),
          ...draggedCenter(base, event.translationX, event.translationY, size),
        }
        const snapped = snappedCenter(dragged, baseSize(size), size)
        const previous = guides.get()
        if (newGuide(snapped.guides, previous)) scheduleOnRN(snapFeedback)
        if (!sameGuides(snapped.guides, previous)) guides.set(snapped.guides)
        live.set({ ...dragged, x: snapped.x, y: snapped.y })
        return
      }
      live.set({
        ...live.get(),
        ...cornerDragged(
          base,
          corner,
          event.translationX,
          event.translationY,
          minScale,
          maxScale
        ),
      })
    },
    onDeactivate: () => {
      guides.set(NO_SNAP)
      end()
    },
  })

  const pinch = usePinchGesture({
    hitSlop,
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
    hitSlop,
    onActivate: () => {
      begin()
      rotationBase.set(live.get().rotation)
      turning.set(true)
    },
    onUpdate: (event) => {
      if (cornerStart.get()) return
      const degrees = rotationBase.get() + (event.rotation * 180) / Math.PI
      const snapped = squaredAngle(degrees)
      if (snapped !== null && !squared.get()) scheduleOnRN(snapFeedback)
      squared.set(snapped !== null)
      live.set({ ...live.get(), rotation: snapped ?? degrees })
    },
    onDeactivate: () => {
      turning.set(false)
      end()
    },
  })

  const gesture = useSimultaneousGestures(pan, pinch, rotation)

  const sizedScale = useSharedValue(committed.scale)
  useEffect(() => {
    sizedScale.set(committed.scale)
  }, [committed.scale, sizedScale])

  const drawn = useDerivedValue(() =>
    holding.get() ? live.get() : placementAt(playheadUs.get())
  )

  const rotationShown = useDerivedValue(() => drawn.get().rotation)

  const box = useAnimatedStyle(() => {
    const size = frameSize.get()
    const placement = drawn.get()
    const timeUs = playheadUs.get()
    const sized = sizedScale.get()
    const base = baseSize(size)
    const width = sized * base.width
    const height = sized * base.height
    return {
      width,
      height,
      opacity: timeUs >= startUs && timeUs < endUs ? 1 : 0.4,
      transform: [
        { translateX: placement.x * size.width - width / 2 },
        { translateY: placement.y * size.height - height / 2 },
        { rotate: `${placement.rotation}deg` },
        { scale: placement.scale / sized },
      ],
    }
  })

  const cornerStyle = (
    placement: Placement,
    size: Size,
    inset: { x: number; y: number },
    signX: number,
    signY: number
  ) => {
    'worklet'
    const boxScale = placement.scale / sizedScale.get()
    const nudge = cornerNudge(
      cornerBox(placement, baseSize(size), size),
      signX,
      signY,
      { frame: size, inset },
      boxScale
    )
    return {
      transform: [
        { translateX: nudge.x },
        { translateY: nudge.y },
        { scale: 1 / Math.max(0.01, boxScale) },
      ],
    }
  }
  const topLeft = useAnimatedStyle(() =>
    cornerStyle(drawn.get(), frameSize.get(), stageInset.get(), -1, -1)
  )
  const bottomRight = useAnimatedStyle(() =>
    cornerStyle(drawn.get(), frameSize.get(), stageInset.get(), 1, 1)
  )

  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={ref}
        style={styles.frame}
        hitSlop={hitSlop}
        onLayout={onLayout}
      >
        <SnapGuideLines guides={guides} />
        <AngleBadge rotation={rotationShown} turning={turning} />
        <Animated.View
          accessible
          accessibilityLabel={accessibilityLabel}
          style={[styles.box, box]}
        >
          <TransformBoxContext
            value={{
              topLeft,
              bottomRight,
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
        style={[styles.corner, styles.bottomRight, box.bottomRight]}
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
    <Animated.View style={[styles.corner, styles.topLeft, box.topLeft]}>
      {children}
    </Animated.View>
  )
}

const snapFeedback = () => void Haptics.selectionAsync()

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
