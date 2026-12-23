import {
  deleteText,
  duplicateText,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  placeLinkedTexts,
  TEXT_SAFE_AREA,
  textRotationOf,
  type TextOverlay,
  type TextPlacement,
} from '@trimo/core'
import { media } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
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
import { rememberCaptionPlacement } from '../captions/captions-store'
import { useEditor } from '../editor-store'
import { useReleasedId } from '../preview-sync'
import { afterPreviewSync } from '../preview-sync-store'
import { clamp } from '../timeline/geometry'
import { textPlacementAt } from '../timeline/keyframes'
import { textAnimationAt } from '../timeline/text-animation'
import { useTool } from '../tools/tool-context'
import { squaredAngle } from '../transform-geometry'
import { draggedCenter, usePreviewFrame } from '../use-preview-frame'
import { holdText, useEngineDraws } from './engine-text-store'
import { type Guides, NO_GUIDES, SNAP_PX } from './guides'
import { TextCorners, useTextCornerStyles } from './text-corners'
import { TextGuides } from './text-guides'
import { maxTextSize, useTextImage } from './use-text-image'

const OUT_OF_RANGE_OPACITY = 0.4

const toDegrees = (radians: number) => {
  'worklet'
  return (radians * 180) / Math.PI
}

export function TextHandle({
  playheadUs,
  isPlaying,
}: {
  playheadUs: SharedValue<number>
  isPlaying: boolean
}) {
  const selectedId = useEditor((state) => state.selectedTextId)
  const releasedId = useReleasedId(selectedId)
  return [releasedId, selectedId]
    .filter((id) => id !== null)
    .map((id) => (
      <TextBox
        key={id}
        textId={id}
        playheadUs={playheadUs}
        isPlaying={isPlaying}
      />
    ))
}

function TextBox({
  textId,
  playheadUs,
  isPlaying,
}: {
  textId: string
  playheadUs: SharedValue<number>
  isPlaying: boolean
}) {
  const text = useEditor((state) =>
    state.history.present.texts.find((candidate) => candidate.id === textId)
  )
  const edit = useEditor((state) => state.edit)
  const selectText = useEditor((state) => state.selectText)
  const setEditingText = useEditor((state) => state.setEditingText)
  if (!text) return null
  return (
    <DraggableText
      text={text}
      playheadUs={playheadUs}
      isPlaying={isPlaying}
      onPlace={(placement, rotation) => {
        const timeUs = playheadUs.get()
        edit((current) =>
          placeLinkedTexts(current, text.id, timeUs, { ...placement, rotation })
        )
        holdText(false)
        rememberCaptionPlacement(text)
      }}
      onDelete={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        edit((current) => deleteText(current, text.id))
        selectText(null)
      }}
      onEdit={() => setEditingText(true)}
      onDuplicate={() => {
        const copyId = randomUUID()
        void Haptics.selectionAsync()
        edit((current) => duplicateText(current, text.id, copyId))
        selectText(copyId)
        const copy = useEditor
          .getState()
          .history.present.texts.find((candidate) => candidate.id === copyId)
        if (copy) playheadUs.set(copy.startUs)
      }}
    />
  )
}

const useHoldRelease = (
  text: TextOverlay,
  rotation: number,
  playheadUs: SharedValue<number>,
  holding: SharedValue<boolean>,
  activeGestures: SharedValue<number>
) => {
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
        ? { placement: textPlacementAt(text, playheadUs.get()), rotation }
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
    [text]
  )
}

const useDrawnByEngine = (
  text: TextOverlay,
  isPlaying: boolean,
  selected: boolean
) => {
  const engineDraws = useEngineDraws(text, isPlaying)
  const drawn = useSharedValue(false)
  useEffect(() => {
    if (!selected) return undefined
    if (engineDraws) return afterPreviewSync(() => drawn.set(true))
    drawn.set(false)
    return undefined
  }, [drawn, engineDraws, selected])
  return drawn
}

function DraggableText({
  text,
  playheadUs,
  isPlaying,
  onPlace,
  onDelete,
  onEdit,
  onDuplicate,
}: {
  text: TextOverlay
  playheadUs: SharedValue<number>
  isPlaying: boolean
  onPlace: (placement: TextPlacement, rotation: number) => void
  onDelete: () => void
  onEdit: () => void
  onDuplicate: () => void
}) {
  const selected = useEditor((state) => state.selectedTextId === text.id)
  const { playing } = useTool()
  const { ref, frame, frameSize, onLayout } = usePreviewFrame()
  const boxSize = useSharedValue({ width: 0, height: 0 })
  const committed = { x: text.x, y: text.y, size: text.size }
  const live = useSharedValue<TextPlacement>(committed)
  const holding = useSharedValue(false)
  const grabbed = useSharedValue<TextPlacement>(committed)
  const pinchBase = useSharedValue(text.size)
  const resizeBase = useSharedValue({ size: text.size, x: 0, y: 0 })
  const activeGestures = useSharedValue(0)
  const guides = useSharedValue<Guides>(NO_GUIDES)
  const rotation = textRotationOf(text)
  const liveRotation = useSharedValue(rotation)
  const rotationBase = useSharedValue(rotation)
  const squared = useSharedValue(false)
  const maxSize = maxTextSize(text)
  const image = useTextImage(text, frame)
  const drawnByEngine = useDrawnByEngine(text, isPlaying, selected)

  useHoldRelease(text, rotation, playheadUs, holding, activeGestures)

  const current = (): TextPlacement => {
    'worklet'
    return holding.get() ? live.get() : textPlacementAt(text, playheadUs.get())
  }

  const angle = () => {
    'worklet'
    return holding.get() ? liveRotation.get() : rotation
  }

  const turnTo = (degrees: number) => {
    'worklet'
    const snapped = squaredAngle(degrees)
    if (snapped !== null && !squared.get()) scheduleOnRN(snapFeedback)
    squared.set(snapped !== null)
    liveRotation.set(snapped ?? degrees)
  }

  const drawn = useDerivedValue(() => {
    const held = holding.get()
    const timeUs = playheadUs.get()
    const placement = held ? live.get() : textPlacementAt(text, timeUs)
    const settled = held || (selected && !playing.get())
    const motion = settled ? null : textAnimationAt(text, timeUs)
    return {
      placement,
      motion,
      rotation: held ? liveRotation.get() : rotation + (motion?.rotation ?? 0),
      scale: (placement.size / maxSize) * (motion?.scale ?? 1),
      held,
      visible: held || (timeUs >= text.startUs && timeUs < text.endUs),
    }
  })

  const begin = () => {
    'worklet'
    if (activeGestures.get() === 0) {
      live.set(current())
      liveRotation.set(angle())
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
        size: clamp(
          pinchBase.get() * event.scale,
          MIN_TEXT_SIZE,
          MAX_TEXT_SIZE
        ),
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
      const box = boxSize.get()
      const scale = live.get().size / maxSize
      const turn = (liveRotation.get() * Math.PI) / 180
      const halfX = (box.width / 2) * scale
      const halfY = (box.height / 2) * scale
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
          MIN_TEXT_SIZE,
          MAX_TEXT_SIZE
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

  const position = useAnimatedStyle(() => {
    const now = drawn.get()
    return {
      transform: [
        {
          translateX:
            (now.placement.x + (now.motion?.dx ?? 0)) * frameSize.get().width -
            boxSize.get().width / 2,
        },
        {
          translateY:
            (now.placement.y + (now.motion?.dy ?? 0)) * frameSize.get().height -
            boxSize.get().height / 2,
        },
        { scale: now.scale },
        { rotate: `${now.rotation}deg` },
      ],
    }
  })

  const shown = useAnimatedStyle(() => {
    const now = drawn.get()
    if (now.visible && drawnByEngine.get() && !now.held) return { opacity: 0 }
    if (now.visible) return { opacity: now.motion?.opacity ?? 1 }
    return { opacity: selected ? OUT_OF_RANGE_OPACITY : 0 }
  })

  const corners = useTextCornerStyles(drawn, boxSize, frameSize)

  if (frame.height === 0 || !image)
    return <View ref={ref} style={styles.frame} onLayout={onLayout} />

  return (
    <View
      ref={ref}
      style={[styles.frame, !selected && styles.released]}
      accessibilityElementsHidden={!selected}
      importantForAccessibility={selected ? 'auto' : 'no-hide-descendants'}
      onLayout={onLayout}
    >
      {selected ? <TextGuides guides={guides} /> : null}
      <Animated.View style={[styles.place, position]}>
        <GestureDetector gesture={gesture}>
          <View
            accessible
            accessibilityLabel={strings.text.move}
            onLayout={(event) =>
              boxSize.set({
                width: event.nativeEvent.layout.width,
                height: event.nativeEvent.layout.height,
              })
            }
            style={[
              styles.box,
              { borderRadius: maxSize * frame.height * 0.25 },
              !selected && styles.borderless,
            ]}
          >
            <Animated.Image
              source={{ uri: image.uri }}
              fadeDuration={0}
              style={[
                {
                  width: image.width / image.scale,
                  height: image.height / image.scale,
                },
                shown,
              ]}
            />
            {selected ? (
              <TextCorners
                corners={corners}
                resize={resize}
                onDelete={onDelete}
                onEdit={onEdit}
                onDuplicate={onDuplicate}
              />
            ) : null}
          </View>
        </GestureDetector>
      </Animated.View>
    </View>
  )
}

const snapFeedback = () => void Haptics.selectionAsync()

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, pointerEvents: 'box-none' },
  released: { pointerEvents: 'none' },
  borderless: { borderColor: 'transparent' },
  place: { position: 'absolute', left: 0, top: 0 },
  box: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: media.foreground,
  },
})
