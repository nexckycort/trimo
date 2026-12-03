import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatPercent } from '@/components/ui/slider-math'
import { Colors, Spacing } from '@/constants/theme'

const formatSigned = (value: number) => {
  'worklet'
  const percent = Math.round(value * 100)
  return percent > 0 ? `+${percent}` : `${percent}`
}

const RANGES = {
  signed: { min: -1, detent: 0, origin: 0 },
  unit: { min: 0 },
}

const FORMATS = { signed: formatSigned, unit: formatPercent }

export function LookSlider({
  label,
  value,
  range,
  disabled = false,
  onCommit,
}: {
  label: string
  value: number
  range: 'signed' | 'unit'
  disabled?: boolean
  onCommit: (value: number) => void
}) {
  const live = useSharedValue(value)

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
        {...RANGES[range]}
        liveValue={live}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityValueText={FORMATS[range](value)}
        onValueCommit={onCommit}
      />
      <SliderValue value={live} format={FORMATS[range]} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  label: { width: 96, color: Colors.text, fontSize: 14 },
})
