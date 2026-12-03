import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Button, ButtonIcon } from '@/components/ui/button'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatPercent } from '@/components/ui/slider-math'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'

export function VolumeControl({
  label,
  value,
  onCommit,
}: {
  label: string
  value: number
  onCommit: (volume: number) => void
}) {
  const live = useSharedValue(value)
  const muted = value === 0

  useEffect(() => {
    live.set(value)
  }, [live, value])

  return (
    <View style={styles.row}>
      <Button
        variant='ghost'
        size='icon'
        accessibilityLabel={muted ? strings.audio.unmute : strings.audio.mute}
        onPress={() => onCommit(muted ? 1 : 0)}
      >
        <ButtonIcon name={muted ? MUTED : SOUND} />
      </Button>
      <Slider
        value={value}
        liveValue={live}
        accessibilityLabel={label}
        accessibilityValueText={`${Math.round(value * 100)}%`}
        onValueCommit={onCommit}
      />
      <SliderValue value={live} format={formatPercent} />
    </View>
  )
}

const MUTED = {
  ios: 'speaker.slash.fill',
  android: 'volume_off',
  web: 'volume_off',
} as const

const SOUND = {
  ios: 'speaker.wave.2.fill',
  android: 'volume_up',
  web: 'volume_up',
} as const

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
})
