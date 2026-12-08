import { media } from '@trimo/theme'
import { memo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { Cover, CoverPlaceholder } from '@/projects/project-card'
import { createStyles } from '@/theme/use-theme'
import { formatSlotDuration } from './slot-duration'

export const SlotChip = memo(function SlotChip({
  index,
  durationUs,
  uri,
  timeUs,
  selected,
  invalid,
  onPress,
}: {
  index: number
  durationUs: number
  uri: string | undefined
  timeUs: number
  selected: boolean
  invalid: boolean
  onPress: (index: number) => void
}) {
  const styles = useStyles()
  const duration = formatSlotDuration(durationUs)
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={strings.templates.slot(index + 1, duration)}
      accessibilityState={{ selected }}
      onPress={() => onPress(index)}
      style={[
        styles.chip,
        selected ? styles.selected : null,
        invalid ? styles.invalid : null,
      ]}
    >
      {uri ? <Cover uri={uri} timeUs={timeUs} /> : <CoverPlaceholder />}
      <View style={styles.number}>
        <Text style={styles.label}>{index + 1}</Text>
      </View>
      <Text style={[styles.label, styles.duration]}>{duration}</Text>
    </Pressable>
  )
})

const useStyles = createStyles((colors) => ({
  chip: {
    width: 60,
    height: 76,
    borderRadius: 10,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.muted,
  },
  selected: { borderColor: colors.primary },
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
