import {
  removeSilences,
  DEFAULT_SILENCE_PARAMS,
  type SilenceParams,
  type SilenceScope,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { useSelectedClip, useTool, useToolState } from '../tools/tool-context'
import { formatMicroseconds } from './format-microseconds'
import { PanelMessage, usePanelStyles } from './panel'
import { ParamSlider } from './param-slider'
import { useSilencePlan } from './use-silence-plan'

const formatDecibels = (value: number) => {
  'worklet'
  return `${Math.round(value)} dB`
}

export function SilencesPanel() {
  const styles = usePanelStyles()
  const { edit } = useTool()
  const project = useToolState((state) => state.project)
  const selected = useSelectedClip()
  const [scope, setScope] = useState<SilenceScope>('clip')
  const [params, setParams] = useState<SilenceParams>(DEFAULT_SILENCE_PARAMS)
  const state = useSilencePlan(project, scope, selected, params)
  const set = (change: Partial<SilenceParams>) =>
    setParams((current) => ({ ...current, ...change }))
  const message =
    state.status === 'failed'
      ? strings.roughCut.failed
      : state.status === 'listening'
        ? strings.roughCut.listening
        : state.silent
          ? strings.roughCut.noAudio
          : state.plan && state.plan.count > 0
            ? strings.roughCut.removes(
                state.plan.count,
                state.plan.removedUs / 1_000_000
              )
            : strings.roughCut.noSilences

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <ToggleGroup
        type='single'
        value={scope}
        accessibilityLabel={strings.roughCut.scope}
        onValueChange={(value) => {
          if (value === 'clip' || value === 'all') setScope(value)
        }}
      >
        <ToggleGroupItem
          value='clip'
          accessibilityLabel={strings.roughCut.scopeClip}
        >
          <ToggleGroupItemText>
            {strings.roughCut.scopeClip}
          </ToggleGroupItemText>
        </ToggleGroupItem>
        <ToggleGroupItem
          value='all'
          accessibilityLabel={strings.roughCut.scopeAll}
        >
          <ToggleGroupItemText>{strings.roughCut.scopeAll}</ToggleGroupItemText>
        </ToggleGroupItem>
      </ToggleGroup>
      <PanelMessage>{message}</PanelMessage>
      <Button
        disabled={!state.plan || state.plan.count === 0}
        onPress={() => {
          const silences = state.silences
          if (!silences) return
          edit((current) =>
            removeSilences(
              current,
              { silences, paddingUs: params.paddingUs, clipIds: state.clipIds },
              randomUUID
            )
          )
          toast(message)
        }}
      >
        <ButtonText>{strings.roughCut.removeAction}</ButtonText>
      </Button>
      <ParamSlider
        label={strings.roughCut.threshold}
        value={params.thresholdDbfs}
        min={-70}
        max={-20}
        step={1}
        format={formatDecibels}
        onValueCommit={(thresholdDbfs) => set({ thresholdDbfs })}
      />
      <ParamSlider
        label={strings.roughCut.minSilence}
        value={params.minDurationUs}
        min={100_000}
        max={2_000_000}
        step={50_000}
        format={formatMicroseconds}
        onValueCommit={(minDurationUs) => set({ minDurationUs })}
      />
      <ParamSlider
        label={strings.roughCut.padding}
        value={params.paddingUs}
        min={0}
        max={500_000}
        step={10_000}
        format={formatMicroseconds}
        onValueCommit={(paddingUs) => set({ paddingUs })}
      />
    </ScrollView>
  )
}
