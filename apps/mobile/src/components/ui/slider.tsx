import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import {
  type AccessibilityActionEvent,
  StyleSheet,
  TextInput,
  type TextStyle,
  View,
} from 'react-native'
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler'
import Animated, {
  createAnimatedComponent,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { createStyles } from '@/theme/use-theme'
import {
  accessibilityStep,
  nudgedValue,
  ratioOf,
  snapToDetent,
  steppedValue,
  valueAtX,
} from './slider-math'
import { font, MIN_TOUCH, radius } from './tokens'

const tick = () => {
  void Haptics.selectionAsync()
}

export function Slider({
  value,
  min = 0,
  max = 1,
  step = 0.01,
  detent,
  origin,
  nudge,
  liveValue,
  disabled = false,
  accessibilityLabel,
  accessibilityValueText,
  onValueChange,
  onValueCommit,
  onValueCancel,
}: {
  value: number
  min?: number
  max?: number
  step?: number
  detent?: number
  origin?: number
  nudge?: number
  liveValue?: SharedValue<number>
  disabled?: boolean
  accessibilityLabel: string
  accessibilityValueText?: string
  onValueChange?: (value: number) => void
  onValueCommit?: (value: number) => void
  onValueCancel?: () => void
}) {
  const styles = useStyles()
  const range = { min, max, step }
  const width = useSharedValue(0)
  const ownValue = useSharedValue(value)
  const live = liveValue ?? ownValue
  const dragging = useSharedValue(false)
  const emitted = useSharedValue(value)

  useEffect(() => {
    emitted.set(value)
    if (!dragging.get()) ownValue.set(value)
  }, [value, ownValue, dragging, emitted])

  const follow = (x: number) => {
    'worklet'
    const previous = live.get()
    const next = snapToDetent(valueAtX(x, width.get(), range), detent, range)
    live.set(next)
    if (next === detent && previous !== detent) scheduleOnRN(tick)
    if (!onValueChange || next === emitted.get()) return
    emitted.set(next)
    scheduleOnRN(onValueChange, next)
  }

  const commit = () => {
    'worklet'
    if (onValueCommit) scheduleOnRN(onValueCommit, live.get())
  }

  const cancel = () => {
    'worklet'
    live.set(value)
    emitted.set(value)
    if (onValueCancel) scheduleOnRN(onValueCancel)
  }

  const pan = usePanGesture({
    enabled: !disabled,
    activeOffsetX: [-2, 2],
    failOffsetY: [-12, 12],
    onActivate: (event) => {
      dragging.set(true)
      follow(event.x)
    },
    onUpdate: (event) => follow(event.x),
    onDeactivate: (event) => (event.canceled ? cancel() : commit()),
    onFinalize: () => dragging.set(false),
  })

  const tap = useTapGesture({
    enabled: !disabled,
    onDeactivate: (event) => {
      if (event.canceled) return
      if (nudge === undefined) {
        follow(event.x)
        commit()
        return
      }
      const previous = live.get()
      const next = nudgedValue(
        previous,
        event.x,
        width.get(),
        nudge,
        range,
        THUMB / 2
      )
      if (next === previous) return
      live.set(next)
      emitted.set(next)
      scheduleOnRN(tick)
      commit()
    },
  })

  const gesture = useCompetingGestures(pan, tap)
  const originRatio = ratioOf(origin ?? min, range)

  const fill = useAnimatedStyle(() => {
    const ratio = ratioOf(live.get(), range)
    const start = Math.min(ratio, originRatio)
    return {
      transform: [
        { translateX: start * width.get() },
        { scaleX: Math.max(ratio, originRatio) - start },
      ],
    }
  })

  const thumb = useAnimatedStyle(() => ({
    transform: [
      { translateX: ratioOf(live.get(), range) * width.get() - THUMB / 2 },
    ],
  }))

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const direction = event.nativeEvent.actionName === 'increment' ? 1 : -1
    const next = steppedValue(
      live.get() + direction * (nudge ?? accessibilityStep(range)),
      range
    )
    live.set(next)
    onValueChange?.(next)
    onValueCommit?.(next)
  }

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole='adjustable'
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(ratioOf(value, range) * 100),
          text: accessibilityValueText,
        }}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
        onLayout={(event) => width.set(event.nativeEvent.layout.width)}
        style={[styles.track, disabled ? styles.disabled : null]}
      >
        <View style={styles.rail}>
          <Animated.View style={[styles.fill, fill]} />
        </View>
        <Animated.View style={[styles.thumb, thumb]} />
      </View>
    </GestureDetector>
  )
}

const AnimatedTextInput = createAnimatedComponent(TextInput)

export function SliderValue({
  value,
  format,
  style,
}: {
  value: SharedValue<number>
  format: (value: number) => string
  style?: TextStyle
}) {
  const styles = useStyles()
  const animatedProps = useAnimatedProps(() => {
    const text = format(value.get())
    return { text, defaultValue: text }
  })
  return (
    <AnimatedTextInput
      editable={false}
      accessible={false}
      importantForAccessibility='no'
      underlineColorAndroid='transparent'
      style={[styles.value, style]}
      animatedProps={animatedProps}
    />
  )
}

const THUMB = 24

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }]

const useStyles = createStyles((colors) => ({
  track: { flex: 1, height: MIN_TOUCH, justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  rail: {
    height: 4,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  fill: {
    ...StyleSheet.absoluteFill,
    transformOrigin: 'left',
    backgroundColor: colors.primary,
  },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.thumb,
    boxShadow: `0 1px 4px ${colors.thumbShadow}`,
  },
  value: {
    ...font.label,
    minWidth: 44,
    padding: 0,
    textAlign: 'right',
    color: colors.mutedForeground,
    fontVariant: ['tabular-nums'],
  },
}))
