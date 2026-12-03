import { MAX_SPEED, MIN_SPEED, setClipSpeed, SPEED_PRESETS } from '@trimo/core'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useSelectedClip, useTool } from '../tools/tool-context'
import {
  formatSpeed,
  formatSpeedPosition,
  positionToSpeed,
  speedToPosition,
} from './speed-math'

export function SpeedPanel() {
  const clip = useSelectedClip()
  const { edit } = useTool()
  const position = clip ? speedToPosition(clip.speed) : 0
  const live = useSharedValue(position)

  useEffect(() => {
    live.set(position)
  }, [live, position])

  if (!clip) return null
  const commit = (speed: number) =>
    edit((current) => setClipSpeed(current, clip.id, speed))
  const preset = SPEED_PRESETS.find((speed) => speed === clip.speed)
  return (
    <View style={styles.panel}>
      <ToggleGroup
        type='single'
        value={preset === undefined ? '' : String(preset)}
        accessibilityLabel={strings.timing.presets}
        onValueChange={(value) => commit(Number(value))}
      >
        {SPEED_PRESETS.map((speed) => (
          <ToggleGroupItem
            key={speed}
            value={String(speed)}
            accessibilityLabel={formatSpeed(speed)}
          >
            <ToggleGroupItemText>{formatSpeed(speed)}</ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <View style={styles.row}>
        <Slider
          value={position}
          min={speedToPosition(MIN_SPEED)}
          max={speedToPosition(MAX_SPEED)}
          detent={0}
          origin={0}
          liveValue={live}
          accessibilityLabel={strings.timing.speed}
          accessibilityValueText={formatSpeed(clip.speed)}
          onValueCommit={(value) => commit(positionToSpeed(value))}
        />
        <SliderValue value={live} format={formatSpeedPosition} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
})
