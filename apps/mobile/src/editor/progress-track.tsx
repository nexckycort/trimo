import { View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { createStyles } from '@/theme/use-theme'

export function ProgressTrack({
  value,
  label,
}: {
  value: SharedValue<number>
  label?: string
}) {
  const styles = useStyles()
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: value.get() }],
  }))
  return (
    <View
      accessibilityRole='progressbar'
      accessibilityLabel={label}
      style={styles.track}
    >
      <Animated.View style={[styles.fill, fill]} />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  fill: {
    height: '100%',
    backgroundColor: colors.tint,
    transformOrigin: 'left',
  },
}))
