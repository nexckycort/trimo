import {
  deleteText,
  duplicateText,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  setTextPlacementAt,
  type TextOverlay,
  type TextPlacement,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { StyleSheet, Text, View } from 'react-native'
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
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
import { textPlacementAt } from '../timeline/keyframes'
import { textAnimationAt } from '../timeline/text-animation'
import { draggedCenter, usePreviewFrame } from '../use-preview-frame'
import { fontFace } from './fonts'
import { type Guides, NO_GUIDES, SAFE_AREA, SNAP_PX } from './guides'
import { TextCorners } from './text-corners'
import { TextGuides } from './text-guides'

export function TextHandle({
  playheadUs,
}: {
  playheadUs: SharedValue<number>
}) {
  const text = useEditor((state) =>
    state.history.present.texts.find(
      (candidate) => candidate.id === state.selectedTextId
    )
  )
  const edit = useEditor((state) => state.edit)
  const selectText = useEditor((state) => state.selectText)
  const setEditingText = useEditor((state) => state.setEditingText)
  if (!text) return null
  return (
    <DraggableText
      key={text.id}
      text={text}
      playheadUs={playheadUs}
      onPlace={(placement) => {
        const timeUs = playheadUs.get()
        edit((current) =>
          setTextPlacementAt(current, text.id, timeUs, placement)
        )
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

function DraggableText({
  text,
  playheadUs,
  onPlace,
  onDelete,
  onEdit,
  onDuplicate,
}: {
  text: TextOverlay
  playheadUs: SharedValue<number>
  onPlace: (placement: TextPlacement) => void
  onDelete: () => void
  onEdit: () => void
  onDuplicate: () => void
}) {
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
  const maxSize =
    text.keyframes.length === 0
      ? text.size
      : Math.max(...text.keyframes.map((key) => key.size))

  useAnimatedReaction(
    () => playheadUs.get(),
    (timeUs, previous) => {
      if (timeUs !== previous && activeGestures.get() === 0) holding.set(false)
    },
    [text]
  )

  const current = (): TextPlacement => {
    'worklet'
    return holding.get() ? live.get() : textPlacementAt(text, playheadUs.get())
  }

  const motion = () => {
    'worklet'
    return holding.get() ? null : textAnimationAt(text, playheadUs.get())
  }

  const boxScale = () => {
    'worklet'
    return (current().size / maxSize) * (motion()?.scale ?? 1)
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
        x - halfWidth < SAFE_AREA.left ||
        x + halfWidth > 1 - SAFE_AREA.right ||
        y - halfHeight < SAFE_AREA.top ||
        y + halfHeight > 1 - SAFE_AREA.bottom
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

  const gesture = useSimultaneousGestures(pan, pinch)

  const resize = usePanGesture({
    block: gesture,
    onActivate: () => {
      begin()
      const box = boxSize.get()
      const scale = live.get().size / maxSize
      resizeBase.set({
        size: live.get().size,
        x: (box.width / 2) * scale,
        y: (box.height / 2) * scale,
      })
    },
    onUpdate: (event) => {
      const base = resizeBase.get()
      live.set({
        ...live.get(),
        size: clamp(
          (base.size *
            Math.hypot(
              base.x + event.translationX,
              base.y + event.translationY
            )) /
            Math.max(1, Math.hypot(base.x, base.y)),
          MIN_TEXT_SIZE,
          MAX_TEXT_SIZE
        ),
      })
    },
    onDeactivate: end,
  })

  const position = useAnimatedStyle(() => {
    const placement = current()
    const offset = motion()
    return {
      transform: [
        {
          translateX:
            (placement.x + (offset?.dx ?? 0)) * frameSize.get().width -
            boxSize.get().width / 2,
        },
        {
          translateY:
            (placement.y + (offset?.dy ?? 0)) * frameSize.get().height -
            boxSize.get().height / 2,
        },
        { scale: boxScale() },
      ],
    }
  })

  const counterScale = useAnimatedStyle(() => ({
    transform: [{ scale: 1 / Math.max(0.01, boxScale()) }],
  }))

  if (frame.height === 0)
    return <View ref={ref} style={styles.frame} onLayout={onLayout} />

  const fontSize = maxSize * frame.height
  const bleed =
    ((text.stroke?.width ?? 0) * fontSize) / 2 +
    (text.shadow ? fontSize * 0.08 : 0)
  return (
    <View ref={ref} style={styles.frame} onLayout={onLayout}>
      <TextGuides guides={guides} />
      <GestureDetector gesture={gesture}>
        <Animated.View
          onLayout={(event) =>
            boxSize.set({
              width: event.nativeEvent.layout.width,
              height: event.nativeEvent.layout.height,
            })
          }
          style={[
            styles.box,
            {
              borderRadius: fontSize * 0.25,
              maxWidth: frame.width * 0.9 + fontSize * 0.8 + bleed * 2 + 3,
            },
            position,
          ]}
        >
          <Text
            accessibilityLabel={strings.text.move}
            style={[
              styles.sizer,
              fontFace(text.font),
              {
                fontSize,
                textAlign: text.align,
                paddingHorizontal: fontSize * 0.4 + bleed,
                paddingTop: fontSize * 0.2 + bleed,
                paddingBottom:
                  fontSize * 0.2 + bleed + (text.shadow ? fontSize * 0.04 : 0),
              },
            ]}
          >
            {text.text}
          </Text>
          <TextCorners
            counterScale={counterScale}
            resize={resize}
            onDelete={onDelete}
            onEdit={onEdit}
            onDuplicate={onDuplicate}
          />
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const snapFeedback = () => void Haptics.selectionAsync()

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, pointerEvents: 'box-none' },
  box: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#ffffff',
  },
  sizer: { color: 'transparent' },
})
