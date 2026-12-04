import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatPercent } from '@/components/ui/slider-math'
import { Spacing } from '@/constants/theme'

export function IntensitySlider({
  label,
  value,
  onCommit,
}: {
  label: string
  value: number
  onCommit: (intensity: number) => void
}) {
  const live = useSharedValue(value)

  useEffect(() => {
    live.set(value)
  }, [live, value])

  return (
    <View style={styles.row}>
      <Slider
        value={value}
        liveValue={live}
        accessibilityLabel={label}
        accessibilityValueText={formatPercent(value)}
        onValueCommit={onCommit}
      />
      <SliderValue value={live} format={formatPercent} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
})
