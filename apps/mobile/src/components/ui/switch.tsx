import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { color, MIN_TOUCH, radius } from './tokens'

export function Switch({
  checked,
  disabled = false,
  accessibilityLabel,
  onCheckedChange,
}: {
  checked: boolean
  disabled?: boolean
  accessibilityLabel: string
  onCheckedChange: (checked: boolean) => void
}) {
  const progress = useSharedValue(checked ? 1 : 0)

  useEffect(() => {
    progress.set(withTiming(checked ? 1 : 0, TIMING))
  }, [checked, progress])

  const onTrack = useAnimatedStyle(() => ({ opacity: progress.get() }))
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.get() * (WIDTH - HEIGHT) }],
  }))

  return (
    <Pressable
      accessibilityRole='switch'
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      hitSlop={(MIN_TOUCH - HEIGHT) / 2}
      onPress={() => {
        void Haptics.selectionAsync()
        onCheckedChange(!checked)
      }}
      style={[styles.track, disabled ? styles.disabled : null]}
    >
      <Animated.View style={[styles.onTrack, onTrack]} />
      <Animated.View style={[styles.thumbSlot, thumb]}>
        <View style={styles.thumb} />
      </Animated.View>
    </Pressable>
  )
}

const WIDTH = 52
const HEIGHT = 32
const INSET = 3

const TIMING = { duration: 160, easing: Easing.out(Easing.cubic) }

const styles = StyleSheet.create({
  track: {
    width: WIDTH,
    height: HEIGHT,
    borderRadius: radius.full,
    backgroundColor: color.border,
    overflow: 'hidden',
  },
  disabled: { opacity: 0.4 },
  onTrack: { ...StyleSheet.absoluteFill, backgroundColor: color.primary },
  thumbSlot: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: HEIGHT,
    height: HEIGHT,
    padding: INSET,
  },
  thumb: {
    flex: 1,
    borderRadius: radius.full,
    backgroundColor: color.foreground,
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.35)',
  },
})
