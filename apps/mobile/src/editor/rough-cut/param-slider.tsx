import { Spacing } from '@trimo/theme'
import { type ComponentProps, useEffect } from 'react'
import { Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { createStyles } from '@/theme/use-theme'

export function ParamSlider({
  label,
  value,
  format,
  ...slider
}: Omit<
  ComponentProps<typeof Slider>,
  'liveValue' | 'accessibilityLabel' | 'accessibilityValueText'
> & {
  label: string
  format: (value: number) => string
}) {
  const styles = useStyles()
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
        {...slider}
        liveValue={live}
        accessibilityLabel={label}
        accessibilityValueText={format(value)}
      />
      <SliderValue value={live} format={format} />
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
