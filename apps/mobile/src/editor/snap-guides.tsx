import { media } from '@trimo/theme'
import { StyleSheet, TextInput, View } from 'react-native'
import Animated, {
  createAnimatedComponent,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { fontFamily } from '@/theme/fonts'
import { formatDegrees, type SnapGuides } from './transform-geometry'

const AnimatedTextInput = createAnimatedComponent(TextInput)

const shown = (on: boolean) => {
  'worklet'
  return { opacity: on ? 1 : 0 }
}

export function SnapGuideLines({
  guides,
}: {
  guides: SharedValue<SnapGuides>
}) {
  const centerX = useAnimatedStyle(() => shown(guides.get().centerX))
  const centerY = useAnimatedStyle(() => shown(guides.get().centerY))
  const left = useAnimatedStyle(() => shown(guides.get().left))
  const right = useAnimatedStyle(() => shown(guides.get().right))
  const top = useAnimatedStyle(() => shown(guides.get().top))
  const bottom = useAnimatedStyle(() => shown(guides.get().bottom))
  return (
    <View pointerEvents='none' style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.vertical, styles.centerX, centerX]} />
      <Animated.View style={[styles.horizontal, styles.centerY, centerY]} />
      <Animated.View style={[styles.vertical, styles.left, left]} />
      <Animated.View style={[styles.vertical, styles.right, right]} />
      <Animated.View style={[styles.horizontal, styles.top, top]} />
      <Animated.View style={[styles.horizontal, styles.bottom, bottom]} />
    </View>
  )
}

export function AngleBadge({
  rotation,
  turning,
}: {
  rotation: SharedValue<number>
  turning: SharedValue<boolean>
}) {
  const style = useAnimatedStyle(() => ({ opacity: turning.get() ? 1 : 0 }))
  const animatedProps = useAnimatedProps<{
    text?: string
    defaultValue?: string
  }>(() => {
    if (!turning.get()) return {}
    const text = formatDegrees(rotation.get())
    return { text, defaultValue: text }
  })
  return (
    <Animated.View pointerEvents='none' style={[styles.badge, style]}>
      <AnimatedTextInput
        editable={false}
        accessible={false}
        importantForAccessibility='no'
        underlineColorAndroid='transparent'
        style={styles.badgeText}
        animatedProps={animatedProps}
      />
    </Animated.View>
  )
}

const LINE = 1.5

const styles = StyleSheet.create({
  vertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: LINE,
    backgroundColor: media.guide,
  },
  horizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: LINE,
    backgroundColor: media.guide,
  },
  centerX: { left: '50%', marginLeft: -LINE / 2 },
  centerY: { top: '50%', marginTop: -LINE / 2 },
  left: { left: 0 },
  right: { right: 0 },
  top: { top: 0 },
  bottom: { bottom: 0 },
  badge: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: media.scrim,
  },
  badgeText: {
    color: media.foreground,
    fontFamily: fontFamily.ui,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    padding: 0,
  },
})
