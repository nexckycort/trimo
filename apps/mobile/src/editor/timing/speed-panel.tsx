import {
  MAX_SPEED,
  MIN_SPEED,
  type Project,
  setAudioClipSpeed,
  setClipSpeed,
  SPEED_PRESETS,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import {
  useSelectedAudioClip,
  useSelectedClip,
  useTool,
} from '../tools/tool-context'
import {
  formatSpeed,
  formatSpeedPosition,
  positionToSpeed,
  speedToPosition,
} from './speed-math'

export function ClipSpeedPanel() {
  const clip = useSelectedClip()
  if (!clip) return null
  return (
    <SpeedControl
      speed={clip.speed}
      change={(project, speed) => setClipSpeed(project, clip.id, speed)}
    />
  )
}

export function AudioSpeedPanel() {
  const clip = useSelectedAudioClip()
  if (!clip) return null
  return (
    <SpeedControl
      speed={clip.speed ?? 1}
      change={(project, speed) => setAudioClipSpeed(project, clip.id, speed)}
    />
  )
}

function SpeedControl({
  speed,
  change,
}: {
  speed: number
  change: (project: Project, speed: number) => Project
}) {
  const { edit } = useTool()
  const position = speedToPosition(speed)
  const live = useSharedValue(position)

  useEffect(() => {
    live.set(position)
  }, [live, position])

  const commit = (next: number) => {
    const project = useEditor.getState().history.present
    const changed = change(project, next)
    if (changed === project && next !== speed) {
      live.set(position)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    }
    edit(() => changed)
  }
  const preset = SPEED_PRESETS.find((option) => option === speed)
  return (
    <View style={styles.panel}>
      <ToggleGroup
        type='single'
        value={preset === undefined ? '' : String(preset)}
        accessibilityLabel={strings.timing.presets}
        onValueChange={(value) => commit(Number(value))}
      >
        {SPEED_PRESETS.map((option) => (
          <ToggleGroupItem
            key={option}
            value={String(option)}
            accessibilityLabel={formatSpeed(option)}
          >
            <ToggleGroupItemText>{formatSpeed(option)}</ToggleGroupItemText>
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
          accessibilityValueText={formatSpeed(speed)}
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
