import { scrollDurationMs } from '@trimo/core'
import { media } from '@trimo/theme'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { RecorderSettings } from './recorder-settings'

export function ScrollingScript({
  prompter,
  running,
}: {
  prompter: Omit<RecorderSettings['prompter'], 'visible'>
  running: boolean
}) {
  const { script, fontSize, speed, mirror } = prompter
  const offset = useSharedValue(0)
  const [distance, setDistance] = useState(0)
  const lineHeight = Math.round(fontSize * LINE_HEIGHT)

  useEffect(() => {
    if (running)
      offset.set(
        withTiming(distance, {
          duration: scrollDurationMs(offset.get(), distance, speed),
          easing: Easing.linear,
          reduceMotion: ReduceMotion.Never,
        })
      )
    return () => cancelAnimation(offset)
  }, [running, distance, speed, offset])

  const scroll = useAnimatedStyle(() => ({
    transform: [{ translateY: -offset.get() }],
  }))

  return (
    <View style={mirror ? styles.mirrored : null}>
      <Animated.View style={[styles.fullHeight, scroll]}>
        <Text
          onLayout={(event) =>
            setDistance(
              Math.max(0, event.nativeEvent.layout.height - lineHeight)
            )
          }
          style={[styles.script, { fontSize, lineHeight }]}
        >
          {script}
        </Text>
      </Animated.View>
    </View>
  )
}

const LINE_HEIGHT = 1.35

const styles = StyleSheet.create({
  mirrored: { transform: [{ scaleX: -1 }] },
  fullHeight: { position: 'absolute', top: 0, left: 0, right: 0 },
  script: {
    color: media.foreground,
    fontWeight: '600',
    textAlign: 'center',
    textShadowColor: media.textShadow,
    textShadowRadius: 4,
  },
})
