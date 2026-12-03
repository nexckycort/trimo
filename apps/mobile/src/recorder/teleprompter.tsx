import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useRecorder, useRecorderActions } from './recorder-context'
import { scrollDurationMs } from './recorder-math'
import { TOP_BAR_HEIGHT } from './recorder-top-bar'

export function Teleprompter() {
  const visible = useRecorder((state) => state.settings.prompter.visible)
  const empty = useRecorder(
    (state) => state.settings.prompter.script.trim() === ''
  )
  const takes = useRecorder((state) => state.takes)
  const actions = useRecorderActions()
  const insets = useSafeAreaInsets()
  const top = { top: insets.top + TOP_BAR_HEIGHT + Spacing.sm }
  if (!visible) return null
  if (empty)
    return (
      <Pressable
        accessibilityRole='button'
        onPress={() => actions.setScriptOpen(true)}
        style={[styles.box, styles.emptyBox, top]}
      >
        <Text style={styles.empty}>{strings.recorder.emptyScript}</Text>
      </Pressable>
    )
  return (
    <Pressable
      accessibilityLabel={strings.recorder.teleprompter}
      accessibilityHint={strings.recorder.prompterHint}
      onPress={actions.togglePrompting}
      style={[styles.box, top]}
    >
      <ScrollingScript key={takes} />
    </Pressable>
  )
}

function ScrollingScript() {
  const script = useRecorder((state) => state.settings.prompter.script)
  const fontSize = useRecorder((state) => state.settings.prompter.fontSize)
  const speed = useRecorder((state) => state.settings.prompter.speed)
  const mirror = useRecorder((state) => state.settings.prompter.mirror)
  const prompting = useRecorder((state) => state.prompting)
  const offset = useSharedValue(0)
  const [distance, setDistance] = useState(0)
  const lineHeight = Math.round(fontSize * LINE_HEIGHT)

  useEffect(() => {
    if (prompting)
      offset.set(
        withTiming(distance, {
          duration: scrollDurationMs(offset.get(), distance, speed),
          easing: Easing.linear,
        })
      )
    return () => cancelAnimation(offset)
  }, [prompting, distance, speed, offset])

  const scroll = useAnimatedStyle(() => ({
    transform: [{ translateY: -offset.get() }],
  }))

  return (
    <View style={mirror ? styles.mirrored : null}>
      <Animated.View style={scroll}>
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
  box: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    height: '30%',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  emptyBox: { alignItems: 'center', justifyContent: 'center' },
  empty: { color: Colors.textSecondary, fontSize: 16, textAlign: 'center' },
  mirrored: { transform: [{ scaleX: -1 }] },
  script: { color: Colors.text, fontWeight: '600', textAlign: 'center' },
})
