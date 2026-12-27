import { media } from '@trimo/theme'
import type { ReactNode } from 'react'
import { StyleSheet, View, type ViewStyle } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { strings } from '@/i18n/strings'
import {
  type DrawnText,
  type TextBoxActions,
  TextCorners,
  useTextCornerStyles,
} from './text-corners'
import type { TextGestures } from './use-text-gestures'

type Size = { width: number; height: number }

export function TextBox({
  drawn,
  boxSize,
  frameSize,
  gestures,
  actions,
  style,
  children,
}: {
  drawn: Pick<SharedValue<DrawnText>, 'get'>
  boxSize: SharedValue<Size>
  frameSize: SharedValue<Size>
  gestures: TextGestures
  actions: TextBoxActions | null
  style: ViewStyle
  children?: ReactNode
}) {
  const corners = useTextCornerStyles(drawn, boxSize, frameSize)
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
  return (
    <Animated.View style={[styles.place, position]}>
      <GestureDetector gesture={gestures.gesture}>
        <View
          accessible
          accessibilityLabel={strings.text.move}
          onLayout={(event) =>
            boxSize.set({
              width: event.nativeEvent.layout.width,
              height: event.nativeEvent.layout.height,
            })
          }
          style={[styles.box, style, !actions && styles.borderless]}
        >
          {children}
          {actions ? (
            <TextCorners
              corners={corners}
              resize={gestures.resize}
              {...actions}
            />
          ) : null}
        </View>
      </GestureDetector>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, top: 0 },
  box: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: media.foreground,
  },
  borderless: { borderColor: 'transparent' },
})
