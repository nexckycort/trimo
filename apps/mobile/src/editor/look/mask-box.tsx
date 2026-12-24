import { Canvas, Path, Skia } from '@shopify/react-native-skia'
import type { LookTarget, Mask } from '@trimo/core'
import { media } from '@trimo/theme'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { use, useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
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
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { strings } from '@/i18n/strings'
import { cancelPreview, previewEdit, useEditor } from '../editor-store'
import { StageInsetContext, stageHitSlop, stageInset } from '../preview-stage'
import type { Placement } from '../transform-geometry'
import { usePreviewFrame } from '../use-preview-frame'
import {
  dragMask,
  HANDLE,
  handlePoint,
  hasHandle,
  type LiveMask,
  type MaskGrab,
  type MaskHandleName,
  type MaskView,
  maskGrabAt,
  maskView,
  pinchMask,
  sameView,
  traceMask,
  turnMask,
} from './mask-geometry'
import { liveMask, maskOf, placeMask } from './placed-mask'

type Size = { width: number; height: number }

const NO_VIEW: MaskView = {
  x: 0,
  y: 0,
  radians: 0,
  unitX: 0,
  unitY: 0,
  halfWidth: 0,
  halfHeight: 0,
  itemRadians: 0,
  itemWidth: 0,
  itemHeight: 0,
}

export function MaskBox({
  target,
  mask,
  placementAt,
  baseSize,
  startUs,
  endUs,
  playheadUs,
}: {
  target: LookTarget
  mask: Mask
  placementAt: (timeUs: number) => Placement
  baseSize: (frame: Size) => Size
  startUs: number
  endUs: number
  playheadUs: SharedValue<number>
}) {
  const shape = mask.shape
  const { ref, frame, frameSize, onLayout } = usePreviewFrame()
  const hitSlop = stageHitSlop(use(StageInsetContext))
  const live = useSharedValue(liveMask(mask))
  const view = useSharedValue(NO_VIEW)
  const panBase = useSharedValue(liveMask(mask))
  const pinchBase = useSharedValue(liveMask(mask))
  const turnBase = useSharedValue(liveMask(mask))
  const startView = useSharedValue(NO_VIEW)
  const touch = useSharedValue({ x: 0, y: 0 })
  const grab = useSharedValue<MaskGrab>('move')
  const activeGestures = useSharedValue(0)
  const { show, place } = useMaskDraft(target, live)

  const viewNow = (): MaskView => {
    'worklet'
    const size = frameSize.get()
    return maskView(
      live.get(),
      shape,
      placementAt(playheadUs.get()),
      baseSize(size),
      size
    )
  }

  useAnimatedReaction(
    viewNow,
    (next, previous) => {
      if (!previous || !sameView(next, previous)) view.set(next)
    },
    [placementAt, baseSize, shape, frame]
  )

  const begin = () => {
    'worklet'
    activeGestures.set(activeGestures.get() + 1)
  }

  const change = (moved: Partial<LiveMask>) => {
    'worklet'
    const next = { ...live.get(), ...moved }
    live.set(next)
    scheduleOnRN(show, next)
  }

  const end = () => {
    'worklet'
    activeGestures.set(activeGestures.get() - 1)
    if (activeGestures.get() === 0) scheduleOnRN(place, live.get())
  }

  const pan = usePanGesture({
    hitSlop,
    onBegin: (event) => {
      const current = viewNow()
      touch.set({ x: event.x, y: event.y })
      startView.set(current)
      grab.set(
        maskGrabAt(touch.get(), current, shape, live.get().feather, {
          frame: frameSize.get(),
          inset: stageInset.get(),
        })
      )
    },
    onActivate: () => {
      begin()
      panBase.set(live.get())
    },
    onUpdate: (event) =>
      change(
        dragMask(panBase.get(), startView.get(), grab.get(), touch.get(), {
          x: event.translationX,
          y: event.translationY,
        })
      ),
    onDeactivate: end,
  })

  const pinch = usePinchGesture({
    hitSlop,
    onActivate: () => {
      begin()
      pinchBase.set(live.get())
    },
    onUpdate: (event) => {
      if (grab.get() === 'move')
        change(pinchMask(pinchBase.get(), shape, event.scale))
    },
    onDeactivate: end,
  })

  const rotation = useRotationGesture({
    hitSlop,
    onActivate: () => {
      begin()
      turnBase.set(live.get())
    },
    onUpdate: (event) => {
      if (grab.get() === 'move')
        change(turnMask(turnBase.get(), (event.rotation * 180) / Math.PI))
    },
    onDeactivate: end,
  })

  const gesture = useSimultaneousGestures(pan, pinch, rotation)

  const outline = useDerivedValue(() => {
    const path = Skia.PathBuilder.Make()
    traceMask(path, shape, view.get())
    return path.build()
  }, [shape])

  const shown = useAnimatedStyle(() => {
    const timeUs = playheadUs.get()
    return { opacity: timeUs >= startUs && timeUs < endUs ? 1 : 0.4 }
  })

  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={ref}
        accessible
        accessibilityLabel={strings.look.maskArea}
        testID='mask-area'
        style={StyleSheet.absoluteFill}
        hitSlop={hitSlop}
        onLayout={onLayout}
      >
        <Animated.View
          pointerEvents='none'
          style={[StyleSheet.absoluteFill, shown]}
        >
          <Canvas style={StyleSheet.absoluteFill}>
            <Path
              path={outline}
              // oxlint-disable-next-line react/style-prop-object -- Skia's paint style is a string
              style='stroke'
              strokeWidth={LINE * 2}
              color={media.handleShadow}
            />
            <Path
              path={outline}
              // oxlint-disable-next-line react/style-prop-object -- Skia's paint style is a string
              style='stroke'
              strokeWidth={LINE}
              color={media.foreground}
            />
          </Canvas>
          {HANDLES.filter((handle) => hasHandle(shape, handle.name)).map(
            (handle) => (
              <Handle
                key={handle.name}
                name={handle.name}
                symbol={handle.symbol}
                view={view}
                live={live}
                frameSize={frameSize}
              />
            )
          )}
        </Animated.View>
      </View>
    </GestureDetector>
  )
}

const useMaskDraft = (target: LookTarget, live: SharedValue<LiveMask>) => {
  const edit = useEditor((state) => state.edit)
  const dragging = useRef(false)
  const { kind, id } = target

  useEffect(() => {
    const follow = () => {
      if (dragging.current) return
      const { draft, history } = useEditor.getState()
      const mask = maskOf(draft ?? history.present, { kind, id })
      if (mask) live.set(liveMask(mask))
    }
    follow()
    const stop = useEditor.subscribe(follow)
    return () => {
      stop()
      cancelPreview()
    }
  }, [kind, id, live])

  return {
    show: (next: LiveMask) => {
      dragging.current = true
      previewEdit((project) => placeMask(project, target, next))
    },
    place: (next: LiveMask) => {
      dragging.current = false
      edit((project) => placeMask(project, target, next))
    },
  }
}

function Handle({
  name,
  symbol,
  view,
  live,
  frameSize,
}: {
  name: MaskHandleName
  symbol: SymbolViewProps['name']
  view: SharedValue<MaskView>
  live: SharedValue<LiveMask>
  frameSize: SharedValue<Size>
}) {
  const place = useAnimatedStyle(() => {
    const current = view.get()
    const point = handlePoint(current, name, live.get().feather, {
      frame: frameSize.get(),
      inset: stageInset.get(),
    })
    return {
      transform: [
        { translateX: point.x - HANDLE / 2 },
        { translateY: point.y - HANDLE / 2 },
        { rotate: `${current.radians}rad` },
      ],
    }
  })
  return (
    <Animated.View style={[styles.handle, place]}>
      <SymbolView name={symbol} size={15} tintColor={media.inverse} />
    </Animated.View>
  )
}

const LINE = 1.5

const HANDLES: readonly {
  name: MaskHandleName
  symbol: SymbolViewProps['name']
}[] = [
  {
    name: 'width',
    symbol: {
      ios: 'arrow.left.and.right',
      android: 'swap_horiz',
      web: 'swap_horiz',
    },
  },
  {
    name: 'height',
    symbol: {
      ios: 'arrow.up.and.down',
      android: 'swap_vert',
      web: 'swap_vert',
    },
  },
  {
    name: 'feather',
    symbol: { ios: 'drop.halffull', android: 'blur_on', web: 'blur_on' },
  },
  {
    name: 'rotate',
    symbol: {
      ios: 'arrow.clockwise',
      android: 'rotate_right',
      web: 'rotate_right',
    },
  },
]

const styles = StyleSheet.create({
  handle: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: HANDLE,
    height: HANDLE,
    borderRadius: HANDLE / 2,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: media.foreground,
    boxShadow: `0 1px 3px ${media.handleShadow}`,
  },
})
