import type { Crop } from '@trimo/core'
import { media } from '@trimo/theme'
import { StyleSheet, View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
} from 'react-native-reanimated'
import { SnapGuideLines } from '@/editor/snap-guides'
import type { SnapGuides } from '@/editor/transform-geometry'
import { frameBar } from './slot-framing'

export function ReframeGuides({
  shown,
  moving,
  guides,
}: {
  shown: SharedValue<Crop>
  moving: SharedValue<boolean>
  guides: SharedValue<SnapGuides>
}) {
  const visible = useAnimatedStyle(() => ({
    opacity: withTiming(moving.get() ? 1 : 0, { duration: FADE_MS }),
  }))
  const barX = useDerivedValue(() =>
    frameBar(shown.get().left, shown.get().right, BAR_LENGTH)
  )
  const barY = useDerivedValue(() =>
    frameBar(shown.get().top, shown.get().bottom, BAR_LENGTH)
  )
  const trackX = useAnimatedStyle(() => ({
    opacity: barX.get().visible ? 1 : 0,
  }))
  const trackY = useAnimatedStyle(() => ({
    opacity: barY.get().visible ? 1 : 0,
  }))
  const widthX = useAnimatedStyle(() => ({ width: barX.get().size }))
  const heightY = useAnimatedStyle(() => ({ height: barY.get().size }))
  const slideX = useAnimatedStyle(() => ({
    transform: [{ translateX: barX.get().offset }],
  }))
  const slideY = useAnimatedStyle(() => ({
    transform: [{ translateY: barY.get().offset }],
  }))
  return (
    <Animated.View
      pointerEvents='none'
      style={[StyleSheet.absoluteFill, visible]}
    >
      <View style={[styles.column, styles.first]} />
      <View style={[styles.column, styles.second]} />
      <View style={[styles.row, styles.upper]} />
      <View style={[styles.row, styles.lower]} />
      <SnapGuideLines guides={guides} />
      <Animated.View style={[styles.trackX, trackX]}>
        <Animated.View style={[styles.thumbX, widthX, slideX]} />
      </Animated.View>
      <Animated.View style={[styles.trackY, trackY]}>
        <Animated.View style={[styles.thumbY, heightY, slideY]} />
      </Animated.View>
    </Animated.View>
  )
}

const FADE_MS = 120
const BAR_LENGTH = 96
const BAR_WIDTH = 5
const THIRD = '33.33%'

const styles = StyleSheet.create({
  column: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: media.line,
  },
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: media.line,
  },
  first: { left: THIRD },
  second: { right: THIRD },
  upper: { top: THIRD },
  lower: { bottom: THIRD },
  trackX: {
    position: 'absolute',
    bottom: 12,
    left: '50%',
    marginLeft: -BAR_LENGTH / 2,
    width: BAR_LENGTH,
    height: BAR_WIDTH,
    borderRadius: BAR_WIDTH / 2,
    backgroundColor: media.scrim,
  },
  trackY: {
    position: 'absolute',
    right: 12,
    top: '50%',
    marginTop: -BAR_LENGTH / 2,
    width: BAR_WIDTH,
    height: BAR_LENGTH,
    borderRadius: BAR_WIDTH / 2,
    backgroundColor: media.scrim,
  },
  thumbX: {
    height: BAR_WIDTH,
    borderRadius: BAR_WIDTH / 2,
    backgroundColor: media.guide,
  },
  thumbY: {
    width: BAR_WIDTH,
    borderRadius: BAR_WIDTH / 2,
    backgroundColor: media.guide,
  },
})
