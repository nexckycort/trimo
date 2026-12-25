import {
  TEXT_SAFE_AREA,
  textRotationOf,
  textSizeRange,
  type TextOverlay,
  type TextPlacement,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import {
  usePanGesture,
  usePinchGesture,
  useRotationGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler'
import {
  type SharedValue,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { clamp } from '../timeline/geometry'
import { squaredAngle } from '../transform-geometry'
import { draggedCenter } from '../use-preview-frame'
import { type BlockBox, boxPlacementAt } from './block-box'
import { holdText } from './engine-text-store'
import { type Guides, NO_GUIDES, SNAP_PX } from './guides'
import { maxTextSize } from './use-text-image'

type Size = { width: number; height: number }

const toDegrees = (radians: number) => {
  'worklet'
  return (radians * 180) / Math.PI
}

const useHoldRelease = (
  text: TextOverlay,
  box: BlockBox | null,
  playheadUs: SharedValue<number>,
  holding: SharedValue<boolean>,
  activeGestures: SharedValue<number>
) => {
  const rotation = textRotationOf(text)

  useAnimatedReaction(
    () => playheadUs.get(),
    (timeUs, previous) => {
      if (timeUs !== previous && activeGestures.get() === 0) holding.set(false)
    },
    [text]
  )

  useAnimatedReaction(
    () =>
      holding.get()
        ? { placement: boxPlacementAt(text, box, playheadUs.get()), rotation }
        : null,
    (next, previous) => {
      if (!next || !previous || activeGestures.get() > 0) return
      if (
        next.rotation !== previous.rotation ||
        next.placement.x !== previous.placement.x ||
        next.placement.y !== previous.placement.y ||
        next.placement.size !== previous.placement.size
      )
        holding.set(false)
    },
    [text, box]
  )
}

export const useTextGestures = ({
  text,
  box,
  live,
  playheadUs,
  frameSize,
  boxSize,
  onPlace,
}: {
  text: TextOverlay
  box: BlockBox | null
  live: SharedValue<TextPlacement>
  playheadUs: SharedValue<number>
  frameSize: SharedValue<Size>
  boxSize: SharedValue<Size>
  onPlace: (placement: TextPlacement, rotation: number) => void
}) => {
  const holding = useSharedValue(false)
  const grabbed = useSharedValue<TextPlacement>(live.get())
  const pinchBase = useSharedValue(text.size)
  const resizeBase = useSharedValue({ size: text.size, x: 0, y: 0 })
  const activeGestures = useSharedValue(0)
  const guides = useSharedValue<Guides>(NO_GUIDES)
  const rotation = textRotationOf(text)
  const liveRotation = useSharedValue(rotation)
  const rotationBase = useSharedValue(rotation)
  const squared = useSharedValue(false)
  const maxSize = maxTextSize(text)
  const sizes = box?.sizes ?? textSizeRange(text)

  useHoldRelease(text, box, playheadUs, holding, activeGestures)

  const turnTo = (degrees: number) => {
    'worklet'
    const snapped = squaredAngle(degrees)
    if (snapped !== null && !squared.get()) scheduleOnRN(snapFeedback)
    squared.set(snapped !== null)
    liveRotation.set(snapped ?? degrees)
  }

  const begin = () => {
    'worklet'
    if (activeGestures.get() === 0) {
      if (!holding.get()) {
        live.set(boxPlacementAt(text, box, playheadUs.get()))
        liveRotation.set(rotation)
      }
      holding.set(true)
      scheduleOnRN(holdText, true)
    }
    activeGestures.set(activeGestures.get() + 1)
  }

  const end = () => {
    'worklet'
    activeGestures.set(activeGestures.get() - 1)
    if (activeGestures.get() === 0)
      scheduleOnRN(onPlace, live.get(), liveRotation.get())
  }

  const pan = usePanGesture({
    hitSlop: 12,
    onActivate: () => {
      begin()
      grabbed.set(live.get())
    },
    onUpdate: (event) => {
      const size = frameSize.get()
      const dragged = draggedCenter(
        grabbed.get(),
        event.translationX,
        event.translationY,
        size
      )
      const centerX = Math.abs(dragged.x - 0.5) * size.width < SNAP_PX
      const centerY = Math.abs(dragged.y - 0.5) * size.height < SNAP_PX
      const x = centerX ? 0.5 : dragged.x
      const y = centerY ? 0.5 : dragged.y
      const scale = live.get().size / maxSize
      const halfWidth = (boxSize.get().width * scale) / 2 / size.width
      const halfHeight = (boxSize.get().height * scale) / 2 / size.height
      const previous = guides.get()
      if ((centerX && !previous.centerX) || (centerY && !previous.centerY))
        scheduleOnRN(snapFeedback)
      const outside =
        x - halfWidth < TEXT_SAFE_AREA.left ||
        x + halfWidth > 1 - TEXT_SAFE_AREA.right ||
        y - halfHeight < TEXT_SAFE_AREA.top ||
        y + halfHeight > 1 - TEXT_SAFE_AREA.bottom
      if (
        centerX !== previous.centerX ||
        centerY !== previous.centerY ||
        outside !== previous.outside
      )
        guides.set({ centerX, centerY, outside })
      live.set({ ...live.get(), x, y })
    },
    onDeactivate: () => {
      guides.set(NO_GUIDES)
      end()
    },
  })

  const pinch = usePinchGesture({
    onActivate: () => {
      begin()
      pinchBase.set(live.get().size)
    },
    onUpdate: (event) => {
      live.set({
        ...live.get(),
        size: clamp(pinchBase.get() * event.scale, sizes.min, sizes.max),
      })
    },
    onDeactivate: end,
  })

  const twist = useRotationGesture({
    onActivate: () => {
      begin()
      rotationBase.set(liveRotation.get())
    },
    onUpdate: (event) => turnTo(rotationBase.get() + toDegrees(event.rotation)),
    onDeactivate: end,
  })

  const gesture = useSimultaneousGestures(pan, pinch, twist)

  const resize = usePanGesture({
    block: gesture,
    onActivate: () => {
      begin()
      const size = boxSize.get()
      const scale = live.get().size / maxSize
      const turn = (liveRotation.get() * Math.PI) / 180
      const halfX = (size.width / 2) * scale
      const halfY = (size.height / 2) * scale
      rotationBase.set(liveRotation.get())
      resizeBase.set({
        size: live.get().size,
        x: halfX * Math.cos(turn) - halfY * Math.sin(turn),
        y: halfX * Math.sin(turn) + halfY * Math.cos(turn),
      })
    },
    onUpdate: (event) => {
      const base = resizeBase.get()
      const x = base.x + event.translationX
      const y = base.y + event.translationY
      live.set({
        ...live.get(),
        size: clamp(
          (base.size * Math.hypot(x, y)) /
            Math.max(1, Math.hypot(base.x, base.y)),
          sizes.min,
          sizes.max
        ),
      })
      turnTo(
        rotationBase.get() +
          toDegrees(Math.atan2(y, x) - Math.atan2(base.y, base.x))
      )
    },
    onDeactivate: () => {
      squared.set(false)
      end()
    },
  })

  return { live, liveRotation, holding, guides, gesture, resize }
}

export type TextGestures = ReturnType<typeof useTextGestures>

const snapFeedback = () => void Haptics.selectionAsync()
