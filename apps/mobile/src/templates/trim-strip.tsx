import type { Asset } from '@trimo/core'
import { media } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { memo, useEffect, useState } from 'react'
import {
  type AccessibilityActionEvent,
  Image,
  StyleSheet,
  View,
} from 'react-native'
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { accessibilityStep } from '@/components/ui/slider-math'
import { MIN_TOUCH, radius } from '@/components/ui/tokens'
import { createStyles } from '@/theme/use-theme'
import { formatTrimTime, startAt, windowLeft, windowSize } from './trim-window'
import { FILM_FRAMES, useFilmstrip } from './use-filmstrip'

const grab = () => {
  void Haptics.selectionAsync()
}

export function TrimStrip({
  asset,
  inUs,
  lengthUs,
  maxInUs,
  live,
  accessibilityLabel,
  onCommit,
}: {
  asset: Asset
  inUs: number
  lengthUs: number
  maxInUs: number
  live: SharedValue<number>
  accessibilityLabel: string
  onCommit: (inUs: number) => void
}) {
  const styles = useStyles()
  const [width, setWidth] = useState(0)
  const grabbedAt = useSharedValue(0)
  const range = { lengthUs, maxInUs }
  const size = windowSize(range, width)

  useEffect(() => {
    live.set(inUs)
  }, [live, inUs])

  const pan = usePanGesture({
    activeOffsetX: [-2, 2],
    failOffsetY: [-12, 12],
    onActivate: (event) => {
      const offset = event.x - windowLeft(live.get(), range, width)
      const inside = offset >= 0 && offset <= size
      grabbedAt.set(inside ? offset : size / 2)
      live.set(startAt(event.x - grabbedAt.get(), range, width))
      scheduleOnRN(grab)
    },
    onUpdate: (event) =>
      live.set(startAt(event.x - grabbedAt.get(), range, width)),
    onDeactivate: (event) => {
      if (event.canceled) {
        live.set(inUs)
        return
      }
      scheduleOnRN(onCommit, live.get())
    },
  })

  const tap = useTapGesture({
    onDeactivate: (event) => {
      if (event.canceled) return
      live.set(startAt(event.x - size / 2, range, width))
      scheduleOnRN(onCommit, live.get())
    },
  })

  const gesture = useCompetingGestures(pan, tap)

  const frame = useAnimatedStyle(() => ({
    transform: [{ translateX: windowLeft(live.get(), range, width) }],
  }))
  const before = useAnimatedStyle(() => ({
    transform: [{ translateX: windowLeft(live.get(), range, width) - width }],
  }))
  const after = useAnimatedStyle(() => ({
    transform: [{ translateX: windowLeft(live.get(), range, width) + size }],
  }))

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const direction = event.nativeEvent.actionName === 'increment' ? 1 : -1
    const step = accessibilityStep({ min: 0, max: maxInUs, step: 100_000 })
    onCommit(
      Math.round(Math.min(Math.max(inUs + direction * step, 0), maxInUs))
    )
  }

  return (
    <GestureDetector gesture={gesture}>
      <View
        testID='trim-strip'
        accessible
        accessibilityRole='adjustable'
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ text: formatTrimTime(inUs) }}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={styles.strip}
      >
        <Film asset={asset} />
        <Animated.View style={[styles.dim, before]} />
        <Animated.View style={[styles.dim, after]} />
        <Animated.View style={[styles.window, { width: size }, frame]} />
      </View>
    </GestureDetector>
  )
}

const Film = memo(function Film({ asset }: { asset: Asset }) {
  const frames = useFilmstrip(asset)
  return (
    <View style={film.row}>
      {SLOTS.map((slot) => (
        <View key={slot} style={film.cell}>
          {frames[slot] ? (
            <Image
              source={{ uri: frames[slot] }}
              resizeMode='cover'
              fadeDuration={150}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </View>
      ))}
    </View>
  )
})

const SLOTS = Array.from({ length: FILM_FRAMES }, (_, index) => index)

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }]

const film = StyleSheet.create({
  row: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  cell: { flex: 1, overflow: 'hidden' },
})

const useStyles = createStyles((colors) => ({
  strip: {
    height: MIN_TOUCH,
    borderRadius: radius.sm,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: media.scrim },
  window: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderWidth: 3,
    borderRadius: radius.sm,
    borderCurve: 'continuous',
    borderColor: colors.tint,
  },
}))
