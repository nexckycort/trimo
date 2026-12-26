import { media } from '@trimo/theme'
import { type AccessibilityActionEvent, StyleSheet, View } from 'react-native'
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { MIN_TOUCH, radius } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import type { Playback } from '../use-playback'
import { progressOf, timeAtX } from './scrub'

const THUMB = 14
const STEP_US = 1_000_000

export function ScrubBar({
  playback,
  durationUs,
  color = media.foreground,
  railColor = media.line,
  testID = 'fullscreen-scrub',
}: {
  playback: Playback
  durationUs: number
  color?: string
  railColor?: string
  testID?: string
}) {
  const { playheadUs, playing, pause, setScrubbing } = playback
  const width = useSharedValue(0)

  const follow = (x: number) => {
    'worklet'
    playheadUs.set(timeAtX(x, width.get(), durationUs))
  }

  const grab = () => {
    'worklet'
    if (playing.get()) scheduleOnRN(pause)
    cancelAnimation(playheadUs)
    scheduleOnRN(setScrubbing, true)
  }

  const release = () => {
    'worklet'
    scheduleOnRN(setScrubbing, false)
  }

  const pan = usePanGesture({
    activeOffsetX: [-2, 2],
    failOffsetY: [-16, 16],
    onActivate: (event) => {
      grab()
      follow(event.x)
    },
    onUpdate: (event) => follow(event.x),
    onDeactivate: release,
  })

  const tap = useTapGesture({
    onDeactivate: (event) => {
      if (event.canceled) return
      grab()
      follow(event.x)
      release()
    },
  })

  const gesture = useCompetingGestures(pan, tap)

  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: progressOf(playheadUs.get(), durationUs) }],
  }))

  const thumb = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          progressOf(playheadUs.get(), durationUs) * width.get() - THUMB / 2,
      },
    ],
  }))

  const onAccessibilityAction = async (event: AccessibilityActionEvent) => {
    const direction = event.nativeEvent.actionName === 'increment' ? 1 : -1
    if (playing.get()) await pause()
    playheadUs.set(
      Math.min(Math.max(playheadUs.get() + direction * STEP_US, 0), durationUs)
    )
  }

  return (
    <GestureDetector gesture={gesture}>
      <View
        testID={testID}
        accessible
        accessibilityRole='adjustable'
        accessibilityLabel={strings.editor.playbackPosition}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={onAccessibilityAction}
        onLayout={(event) => width.set(event.nativeEvent.layout.width)}
        style={styles.track}
      >
        <View style={[styles.rail, { backgroundColor: railColor }]}>
          <Animated.View
            style={[styles.fill, { backgroundColor: color }, fill]}
          />
        </View>
        <Animated.View
          style={[styles.thumb, { backgroundColor: color }, thumb]}
        />
      </View>
    </GestureDetector>
  )
}

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }]

const styles = StyleSheet.create({
  track: { height: MIN_TOUCH, justifyContent: 'center' },
  rail: {
    height: 3,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  fill: {
    flex: 1,
    transformOrigin: 'left',
  },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: radius.full,
  },
})
