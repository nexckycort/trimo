import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { color, font, space } from './tokens'

export function Progress({
  value,
  label,
}: {
  value: SharedValue<number>
  label: (percent: number) => string
}) {
  const [percent, setPercent] = useState(0)

  useAnimatedReaction(
    () => Math.round(Math.min(Math.max(value.get(), 0), 1) * 100),
    (next, previous) => {
      if (next !== previous) scheduleOnRN(setPercent, next)
    }
  )

  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.min(Math.max(value.get(), 0), 1) }],
  }))

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label(percent)}</Text>
      <View
        accessibilityRole='progressbar'
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={styles.track}
      >
        <Animated.View style={[styles.fill, fill]} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: space.md },
  label: { ...font.button, color: color.foreground },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: color.popover,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: color.primary,
    transformOrigin: 'left',
  },
})
