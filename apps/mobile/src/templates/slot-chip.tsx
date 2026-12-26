import { formatSlotDuration } from '@trimo/core'
import { media } from '@trimo/theme'
import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { useIsMissing } from '@/editor/missing-media-store'
import { strings } from '@/i18n/strings'
import { Cover, CoverPlaceholder } from '@/projects/project-card'
import { createStyles } from '@/theme/use-theme'
import { CHIP_HEIGHT, CHIP_WIDTH } from './slot-drag'

export const SlotChip = memo(function SlotChip({
  index,
  name,
  durationUs,
  uri,
  timeUs,
  active,
  selected,
  invalid,
  onPress,
  onMove,
}: {
  index: number
  name?: string
  durationUs: number
  uri: string | undefined
  timeUs: number
  active: SharedValue<number>
  selected: boolean
  invalid: boolean
  onPress: (index: number) => void
  onMove: (index: number, step: 1 | -1) => void
}) {
  const styles = useStyles()
  const missing = useIsMissing(uri)
  const duration = formatSlotDuration(durationUs)
  const ring = useAnimatedStyle(() => ({
    opacity: active.get() === index ? 1 : 0,
  }))
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={strings.templates.slot(index + 1, name ?? duration)}
      accessibilityState={{ selected }}
      accessibilityHint={strings.templates.swapHint}
      accessibilityActions={ACTIONS}
      onAccessibilityAction={(event) =>
        onMove(index, event.nativeEvent.actionName === 'next' ? 1 : -1)
      }
      onPress={() => onPress(index)}
      style={[styles.chip, invalid ? styles.invalid : null]}
    >
      {uri && !missing ? (
        <Cover uri={uri} timeUs={timeUs} />
      ) : (
        <CoverPlaceholder missing={missing} />
      )}
      <View style={styles.number}>
        <Text style={styles.label}>{index + 1}</Text>
      </View>
      <Text style={[styles.label, styles.duration]}>{name ?? duration}</Text>
      <Animated.View style={[styles.ring, ring]} />
    </Pressable>
  )
})

const ACTIONS = [
  { name: 'previous', label: strings.templates.moveBack },
  { name: 'next', label: strings.templates.moveForward },
]

const useStyles = createStyles((colors) => ({
  chip: {
    width: CHIP_WIDTH,
    height: CHIP_HEIGHT,
    borderRadius: 10,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.muted,
  },
  ring: {
    ...StyleSheet.absoluteFill,
    borderWidth: 3,
    borderRadius: 8,
    borderCurve: 'continuous',
    borderColor: colors.tint,
    pointerEvents: 'none',
  },
  invalid: { borderColor: colors.destructive },
  number: {
    position: 'absolute',
    top: 2,
    left: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: media.scrim,
  },
  label: {
    color: media.foreground,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  duration: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingVertical: 1,
    textAlign: 'center',
    backgroundColor: media.scrim,
  },
}))
