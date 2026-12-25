import {
  blockMembers,
  placeTextBlockFrame,
  textBlockFrame,
  type TextOverlay,
  type TextPlacement,
  textRotationOf,
} from '@trimo/core'
import { media } from '@trimo/theme'
import { StyleSheet, View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated'
import { useEditor, useProject } from '../editor-store'
import { textPlacementAt } from '../timeline/keyframes'
import { textAnimationAt } from '../timeline/text-animation'
import { useTool } from '../tools/tool-context'
import { usePreviewFrame } from '../use-preview-frame'
import {
  type BlockBox,
  blockBoxOf,
  boxPlacementAt,
  carriedPlacement,
} from './block-box'
import { holdText } from './engine-text-store'
import { TextBox } from './text-box'
import { TextGuides } from './text-guides'
import { useDrawnByEngine } from './use-drawn-by-engine'
import { useTextActions } from './use-text-actions'
import { type TextGestures, useTextGestures } from './use-text-gestures'
import { maxTextSize, useTextImage } from './use-text-image'

type Size = { width: number; height: number }

const OUT_OF_RANGE_OPACITY = 0.4

export function BlockHandle({
  text,
  playheadUs,
  isPlaying,
}: {
  text: TextOverlay
  playheadUs: SharedValue<number>
  isPlaying: boolean
}) {
  const project = useProject()
  const members = blockMembers(project.texts, text.id)
  const box = blockBoxOf(project, text)
  const selected = useEditor((state) => state.selectedTextId === text.id)
  const edit = useEditor((state) => state.edit)
  const { ref, frame, frameSize, onLayout } = usePreviewFrame()
  const boxSize = useSharedValue({ width: 0, height: 0 })
  const live = useSharedValue({ x: text.x, y: text.y, size: text.size })
  const actions = useTextActions(text, playheadUs)
  const rotation = textRotationOf(text)
  const maxSize = maxTextSize(text)
  const drawnByEngine = useDrawnByEngine(members, isPlaying, selected)
  const gestures = useTextGestures({
    text,
    box,
    live,
    playheadUs,
    frameSize,
    boxSize,
    onPlace: (placement, degrees) => {
      const timeUs = playheadUs.get()
      edit((current) =>
        placeTextBlockFrame(current, text.id, timeUs, {
          ...placement,
          rotation: degrees,
        })
      )
      const placed = textBlockFrame(
        useEditor.getState().history.present,
        text.id,
        timeUs
      )
      if (placed) live.set({ x: placed.x, y: placed.y, size: placed.size })
      holdText(false)
    },
  })
  const { liveRotation, holding } = gestures

  const drawn = useDerivedValue(() => {
    const held = holding.get()
    const placement = held
      ? live.get()
      : boxPlacementAt(text, box, playheadUs.get())
    return {
      placement,
      motion: null,
      rotation: held ? liveRotation.get() : rotation,
      scale: placement.size / maxSize,
    }
  })

  if (frame.height === 0 || !box)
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
      {members.map((member) => (
        <MemberImage
          key={member.id}
          member={member}
          anchor={text}
          box={box}
          frame={frame}
          frameSize={frameSize}
          playheadUs={playheadUs}
          live={live}
          gestures={gestures}
          drawnByEngine={drawnByEngine}
          selected={selected}
        />
      ))}
      <TextBox
        drawn={drawn}
        boxSize={boxSize}
        frameSize={frameSize}
        gestures={gestures}
        actions={selected ? actions : null}
        style={{
          width: box.width * maxSize * frame.height,
          height: box.height * maxSize * frame.height,
        }}
      />
    </View>
  )
}

function MemberImage({
  member,
  anchor,
  box,
  frame,
  frameSize,
  playheadUs,
  live,
  gestures,
  drawnByEngine,
  selected,
}: {
  member: TextOverlay
  anchor: TextOverlay
  box: BlockBox
  frame: Size
  frameSize: SharedValue<Size>
  playheadUs: SharedValue<number>
  live: SharedValue<TextPlacement>
  gestures: TextGestures
  drawnByEngine: SharedValue<boolean>
  selected: boolean
}) {
  const { playing } = useTool()
  const image = useTextImage(member, frame)
  const { liveRotation, holding } = gestures
  const width = image ? image.width / image.scale : 0
  const height = image ? image.height / image.scale : 0
  const rotation = textRotationOf(member)
  const anchorRotation = textRotationOf(anchor)
  const maxSize = maxTextSize(member)

  const drawn = useAnimatedStyle(() => {
    const held = holding.get()
    const timeUs = playheadUs.get()
    const size = frameSize.get()
    const settled = held || (selected && !playing.get())
    const motion = settled ? null : textAnimationAt(member, timeUs)
    const turn = held ? liveRotation.get() - anchorRotation : 0
    const own = textPlacementAt(member, timeUs)
    const placement = held
      ? carriedPlacement(
          own,
          boxPlacementAt(anchor, box, timeUs),
          live.get(),
          turn,
          size
        )
      : own
    const visible = held || (timeUs >= member.startUs && timeUs < member.endUs)
    const engineDraws = visible && !held && drawnByEngine.get()
    const faded = selected ? OUT_OF_RANGE_OPACITY : 0
    return {
      opacity: engineDraws ? 0 : visible ? (motion?.opacity ?? 1) : faded,
      transform: [
        {
          translateX:
            (placement.x + (motion?.dx ?? 0)) * size.width - width / 2,
        },
        {
          translateY:
            (placement.y + (motion?.dy ?? 0)) * size.height - height / 2,
        },
        { scale: (placement.size / maxSize) * (motion?.scale ?? 1) },
        { rotate: `${rotation + turn + (motion?.rotation ?? 0)}deg` },
      ],
    }
  })

  if (!image) return null
  return (
    <Animated.View style={[styles.member, { width, height }, drawn]}>
      <Animated.Image
        source={{ uri: image.uri }}
        fadeDuration={0}
        style={{ width, height }}
      />
      {selected && member.id === anchor.id ? (
        <View style={styles.edited} />
      ) : null}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, pointerEvents: 'box-none' },
  released: { pointerEvents: 'none' },
  member: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
  edited: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
    borderColor: media.line,
  },
})
