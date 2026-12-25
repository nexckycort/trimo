import {
  isInTextBlock,
  placeLinkedTexts,
  textRotationOf,
  type TextOverlay,
} from '@trimo/core'
import { StyleSheet, View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated'
import { rememberCaptionPlacement } from '../captions/captions-store'
import { useEditor } from '../editor-store'
import { useReleasedId } from '../preview-sync'
import { textPlacementAt } from '../timeline/keyframes'
import { textAnimationAt } from '../timeline/text-animation'
import { useTool } from '../tools/tool-context'
import { usePreviewFrame } from '../use-preview-frame'
import { BlockHandle } from './block-handle'
import { holdText } from './engine-text-store'
import { TextBox } from './text-box'
import { TextGuides } from './text-guides'
import { useDrawnByEngine } from './use-drawn-by-engine'
import { useTextActions } from './use-text-actions'
import { useTextGestures } from './use-text-gestures'
import { maxTextSize, useTextImage } from './use-text-image'

const OUT_OF_RANGE_OPACITY = 0.4

type HandleProps = { playheadUs: SharedValue<number>; isPlaying: boolean }

const useHandleKey = (textId: string | null) =>
  useEditor(
    (state) =>
      state.history.present.texts.find((text) => text.id === textId)?.block ??
      textId
  )

export function TextHandle({ playheadUs, isPlaying }: HandleProps) {
  const selectedId = useEditor((state) => state.selectedTextId)
  const releasedId = useReleasedId(selectedId)
  const selectedKey = useHandleKey(selectedId)
  const releasedKey = useHandleKey(releasedId)
  return [
    { id: releasedKey === selectedKey ? null : releasedId, key: releasedKey },
    { id: selectedId, key: selectedKey },
  ].map((handle) =>
    handle.id === null ? null : (
      <SelectedText
        key={handle.key}
        textId={handle.id}
        playheadUs={playheadUs}
        isPlaying={isPlaying}
      />
    )
  )
}

function SelectedText({ textId, ...props }: HandleProps & { textId: string }) {
  const text = useEditor((state) =>
    state.history.present.texts.find((candidate) => candidate.id === textId)
  )
  if (!text) return null
  if (isInTextBlock(text)) return <BlockHandle text={text} {...props} />
  return <SingleText text={text} {...props} />
}

function SingleText({
  text,
  playheadUs,
  isPlaying,
}: HandleProps & { text: TextOverlay }) {
  const selected = useEditor((state) => state.selectedTextId === text.id)
  const edit = useEditor((state) => state.edit)
  const { playing } = useTool()
  const { ref, frame, frameSize, onLayout } = usePreviewFrame()
  const boxSize = useSharedValue({ width: 0, height: 0 })
  const live = useSharedValue({ x: text.x, y: text.y, size: text.size })
  const actions = useTextActions(text, playheadUs)
  const rotation = textRotationOf(text)
  const maxSize = maxTextSize(text)
  const image = useTextImage(text, frame)
  const drawnByEngine = useDrawnByEngine([text], isPlaying, selected)
  const gestures = useTextGestures({
    text,
    box: null,
    live,
    playheadUs,
    frameSize,
    boxSize,
    onPlace: (placement, degrees) => {
      const timeUs = playheadUs.get()
      edit((current) =>
        placeLinkedTexts(current, text.id, timeUs, {
          ...placement,
          rotation: degrees,
        })
      )
      holdText(false)
      rememberCaptionPlacement(text)
    },
  })
  const { liveRotation, holding } = gestures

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

  const shown = useAnimatedStyle(() => {
    const now = drawn.get()
    if (now.visible && drawnByEngine.get() && !now.held) return { opacity: 0 }
    if (now.visible) return { opacity: now.motion?.opacity ?? 1 }
    return { opacity: selected ? OUT_OF_RANGE_OPACITY : 0 }
  })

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
      {selected ? <TextGuides guides={gestures.guides} /> : null}
      <TextBox
        drawn={drawn}
        boxSize={boxSize}
        frameSize={frameSize}
        gestures={gestures}
        actions={selected ? actions : null}
        style={{ borderRadius: maxSize * frame.height * 0.25 }}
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
      </TextBox>
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, pointerEvents: 'box-none' },
  released: { pointerEvents: 'none' },
})
