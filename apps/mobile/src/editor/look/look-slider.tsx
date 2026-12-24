import {
  MAX_MASK_POSITION,
  MAX_MASK_SIZE,
  MIN_MASK_POSITION,
  MIN_MASK_SIZE,
  type Project,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatPercent } from '@/components/ui/slider-math'
import { createStyles } from '@/theme/use-theme'
import { useLiveEdit } from '../tools/use-live-edit'
import { formatDegrees, formatOffset } from '../transform-geometry'

const formatSigned = (value: number) => {
  'worklet'
  const percent = Math.round(value * 100)
  return percent > 0 ? `+${percent}` : `${percent}`
}

const RANGES = {
  signed: { min: -1, detent: 0, origin: 0 },
  unit: { min: 0 },
  position: {
    min: MIN_MASK_POSITION,
    max: MAX_MASK_POSITION,
    detent: 0.5,
    origin: 0.5,
  },
  size: { min: MIN_MASK_SIZE, max: MAX_MASK_SIZE, detent: 1, origin: 1 },
  degrees: { min: -180, max: 180, step: 1, detent: 0, origin: 0, nudge: 1 },
}

const POINT = 0.01

const FORMATS = {
  signed: formatSigned,
  unit: formatPercent,
  position: formatOffset,
  size: formatPercent,
  degrees: formatDegrees,
}

export function LookSlider({
  label,
  value,
  range,
  disabled = false,
  change,
}: {
  label: string
  value: number
  range: keyof typeof RANGES
  disabled?: boolean
  change: (project: Project, value: number) => Project
}) {
  const styles = useStyles()
  const live = useSharedValue(value)
  const liveEdit = useLiveEdit(change)

  useEffect(() => {
    live.set(value)
  }, [live, value])

  return (
    <View style={styles.row}>
      <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.5}>
        {label}
      </Text>
      <Slider
        value={value}
        nudge={POINT}
        {...RANGES[range]}
        liveValue={live}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityValueText={FORMATS[range](value)}
        {...liveEdit}
      />
      <SliderValue value={live} format={FORMATS[range]} />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  label: { width: 96, color: colors.foreground, fontSize: 14 },
}))
