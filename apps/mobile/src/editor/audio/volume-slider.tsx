import { useEffect } from 'react'
import { type AccessibilityActionEvent, StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Colors } from '@/constants/theme'
import { clamp } from '../timeline/geometry'

export function VolumeSlider({
  label,
  value,
  level: drivenLevel,
  onChange,
}: {
  label: string
  value: number
  level?: SharedValue<number>
  onChange: (value: number) => void
}) {
  const width = useSharedValue(0)
  const ownLevel = useSharedValue(value)
  const level = drivenLevel ?? ownLevel

  useEffect(() => {
    ownLevel.set(value)
  }, [value, ownLevel])

  const follow = (x: number) => {
    'worklet'
    const trackWidth = width.get()
    if (trackWidth > 0) level.set(clamp(x / trackWidth, 0, 1))
  }

  const pan = usePanGesture({
    minDistance: 0,
    onActivate: (event) => follow(event.x),
    onUpdate: (event) => follow(event.x),
    onDeactivate: () => {
      scheduleOnRN(onChange, Math.round(level.get() * 100) / 100)
    },
  })

  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: level.get() }],
  }))
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: level.get() * width.get() - THUMB / 2 }],
  }))

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const step = event.nativeEvent.actionName === 'increment' ? 0.1 : -0.1
    onChange(clamp(Math.round((value + step) * 10) / 10, 0, 1))
  }

  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.track}
        onLayout={(event) => width.set(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole='adjustable'
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
      >
        <View style={styles.rail}>
          <Animated.View style={[styles.fill, fill]} />
        </View>
        <Animated.View style={[styles.thumb, thumb]} />
      </View>
    </GestureDetector>
  )
}

const THUMB = 20

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }]

const styles = StyleSheet.create({
  track: { flex: 1, height: 36, justifyContent: 'center' },
  rail: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: Colors.border,
  },
  fill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    transformOrigin: 'left',
    backgroundColor: Colors.primary,
  },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: Colors.text,
  },
})
