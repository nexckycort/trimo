import { positionText, type TextOverlay } from '@trimo/core'
import { useEffect, useState } from 'react'
import { type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { clamp } from '../timeline/geometry'

export function TextHandle() {
  const text = useEditor((state) =>
    state.history.present.texts.find(
      (candidate) => candidate.id === state.selectedTextId
    )
  )
  const edit = useEditor((state) => state.edit)
  if (!text) return null
  return (
    <DraggableText
      key={text.id}
      text={text}
      onMove={(x, y) => edit((current) => positionText(current, text.id, x, y))}
    />
  )
}

function DraggableText({
  text,
  onMove,
}: {
  text: TextOverlay
  onMove: (x: number, y: number) => void
}) {
  const [frame, setFrame] = useState({ width: 0, height: 0 })
  const frameSize = useSharedValue(frame)
  const boxSize = useSharedValue({ width: 0, height: 0 })
  const center = useSharedValue({ x: text.x, y: text.y })
  const grabbed = useSharedValue({ x: text.x, y: text.y })

  useEffect(() => {
    center.set({ x: text.x, y: text.y })
  }, [text.x, text.y, center])

  const pan = usePanGesture({
    hitSlop: 12,
    onActivate: () => {
      grabbed.set(center.get())
    },
    onUpdate: (event) => {
      const size = frameSize.get()
      if (size.width === 0 || size.height === 0) return
      center.set({
        x: clamp(grabbed.get().x + event.translationX / size.width, 0, 1),
        y: clamp(grabbed.get().y + event.translationY / size.height, 0, 1),
      })
    },
    onDeactivate: () => {
      scheduleOnRN(onMove, center.get().x, center.get().y)
    },
  })

  const position = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          center.get().x * frameSize.get().width - boxSize.get().width / 2,
      },
      {
        translateY:
          center.get().y * frameSize.get().height - boxSize.get().height / 2,
      },
    ],
  }))

  const onFrameLayout = (event: LayoutChangeEvent) => {
    const layout = event.nativeEvent.layout
    frameSize.set({ width: layout.width, height: layout.height })
    setFrame({ width: layout.width, height: layout.height })
  }

  const fontSize = text.size * frame.height
  return (
    <View style={styles.frame} onLayout={onFrameLayout}>
      <GestureDetector gesture={pan}>
        <Animated.View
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
            {
              borderRadius: fontSize * 0.25,
              maxWidth: frame.width * 0.9 + fontSize * 0.8 + 3,
            },
            position,
          ]}
        >
          <Text
            style={[
              styles.sizer,
              {
                fontSize,
                paddingHorizontal: fontSize * 0.4,
                paddingVertical: fontSize * 0.2,
              },
            ]}
          >
            {text.text}
          </Text>
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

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
  sizer: { color: 'transparent', fontWeight: '700', textAlign: 'center' },
})
