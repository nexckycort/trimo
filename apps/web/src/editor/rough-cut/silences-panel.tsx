import {
  removeSilences,
  DEFAULT_SILENCE_PARAMS,
  type SilenceScope,
  type SilenceParams,
} from '@trimo/core'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { useSelectedClip, useToolState } from '../tools/tool-hooks'
import { ParamSlider } from './param-slider'
import { useSilencePlan } from './use-silence-plan'

export function SilencesPanel() {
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
                state.plan.removedUs / 1e6
              )
            : strings.roughCut.noSilences
  return (
    <div className='flex flex-col gap-4'>
      <ToggleGroup
        type='single'
        aria-label={strings.roughCut.scope}
        value={scope}
        onValueChange={(value) => {
          if (value === 'clip' || value === 'all') setScope(value)
        }}
        className='w-full'
      >
        <ToggleGroupItem value='clip'>
          {strings.roughCut.scopeClip}
        </ToggleGroupItem>
        <ToggleGroupItem value='all'>
          {strings.roughCut.scopeAll}
        </ToggleGroupItem>
      </ToggleGroup>
      <ParamSlider
        label={strings.roughCut.threshold}
        value={params.thresholdDbfs}
        min={-70}
        max={-20}
        step={1}
        format={(value) => `${value} dB`}
        onChange={(thresholdDbfs) => set({ thresholdDbfs })}
      />
      <ParamSlider
        label={strings.roughCut.minSilence}
        value={params.minDurationUs}
        min={100_000}
        max={2_000_000}
        step={50_000}
        format={seconds}
        onChange={(minDurationUs) => set({ minDurationUs })}
      />
      <ParamSlider
        label={strings.roughCut.padding}
        value={params.paddingUs}
        min={0}
        max={500_000}
        step={10_000}
        format={seconds}
        onChange={(paddingUs) => set({ paddingUs })}
      />
      <p role='status' className='text-sm text-muted-foreground'>
        {message}
      </p>
      <Button
        disabled={!state.plan || state.plan.count === 0}
        onClick={() => {
          const silences = state.silences
          if (!silences) return
          edit((current) =>
            removeSilences(
              current,
              { silences, paddingUs: params.paddingUs, clipIds: state.clipIds },
              () => crypto.randomUUID()
            )
          )
          toast(message)
        }}
      >
        {strings.roughCut.removeAction}
      </Button>
    </div>
  )
}

const seconds = (us: number) => `${(us / 1e6).toFixed(2)} s`
