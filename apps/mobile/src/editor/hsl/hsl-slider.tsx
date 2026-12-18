import { HSL_LIMITS, type HslMix } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'

const formatDegrees = (value: number) => {
  'worklet'
  const rounded = Math.round(value)
  return `${rounded > 0 ? '+' : ''}${rounded}°`
}

const formatPoints = (value: number) => {
  'worklet'
  const rounded = Math.round(value)
  return `${rounded > 0 ? '+' : ''}${rounded}%`
}

const FORMATS = {
  hue: formatDegrees,
  saturation: formatPoints,
  lightness: formatPoints,
}

export function HslSlider({
  channel,
  value,
  onCommit,
}: {
  channel: keyof HslMix
  value: number
  onCommit: (channel: keyof HslMix, value: number) => void
}) {
  const styles = useStyles()
  const live = useSharedValue(value)
  const label = strings.hsl[channel]
  const format = FORMATS[channel]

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
        min={-HSL_LIMITS[channel]}
        max={HSL_LIMITS[channel]}
        step={1}
        detent={0}
        origin={0}
        nudge={1}
        liveValue={live}
        accessibilityLabel={label}
        accessibilityValueText={format(value)}
        onValueCommit={(next) => onCommit(channel, next)}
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
