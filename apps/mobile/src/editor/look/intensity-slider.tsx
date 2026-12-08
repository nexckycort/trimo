import type { Project } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatPercent } from '@/components/ui/slider-math'
import { useLiveEdit } from '../tools/use-live-edit'

export function IntensitySlider({
  label,
  value,
  change,
}: {
  label: string
  value: number
  change: (project: Project, intensity: number) => Project
}) {
  const live = useSharedValue(value)
  const liveEdit = useLiveEdit(change)

  useEffect(() => {
    live.set(value)
  }, [live, value])

  return (
    <View style={styles.row}>
      <Slider
        value={value}
        nudge={POINT}
        liveValue={live}
        accessibilityLabel={label}
        accessibilityValueText={formatPercent(value)}
        {...liveEdit}
      />
      <SliderValue value={live} format={formatPercent} />
    </View>
  )
}

const POINT = 0.01

const styles = StyleSheet.create({
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
})
