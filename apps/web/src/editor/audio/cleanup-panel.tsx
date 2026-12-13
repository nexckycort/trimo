import {
  type AudioClip,
  MAX_DUCK_ATTACK_US,
  MAX_DUCK_DB,
  MAX_DUCK_RELEASE_US,
  MIN_DUCK_ATTACK_US,
  MIN_DUCK_DB,
  MIN_DUCK_RELEASE_US,
  type Project,
  setAudioClipDuck,
  setAudioClipEnhanceVoice,
  setAudioClipNoiseReduction,
  setAudioClipVoice,
  setClipEnhanceVoice,
  setClipNoiseReduction,
  voiceWindows,
} from '@trimo/core'
import type { ReactNode } from 'react'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { LiveSlider } from '../tools/live-slider'
import {
  useLiveSelectedClip,
  useSelectedClip,
  useToolState,
} from '../tools/tool-hooks'
import { useLiveSelectedAudio, useSelectedAudio } from './selection'
import { useVoiceStatus } from './use-voice-activity'

export function ClipCleanupPanel() {
  const clip = useSelectedClip()
  const live = useLiveSelectedClip()
  if (!clip || !live) return null
  return (
    <div className='flex flex-col gap-4'>
      <Row label={strings.audio.enhanceVoice}>
        <Switch
          aria-label={strings.audio.enhanceVoice}
          checked={clip.enhanceVoice === true}
          onCheckedChange={(enabled) =>
            edit((project) => setClipEnhanceVoice(project, clip.id, enabled))
          }
        />
      </Row>
      <NoiseSlider
        value={live.noiseReduction ?? 0}
        id={clip.id}
        change={setClipNoiseReduction}
      />
    </div>
  )
}

export function AudioCleanupPanel() {
  const clip = useSelectedAudio()
  const live = useLiveSelectedAudio()
  if (!clip || !live) return null
  return (
    <div className='flex flex-col gap-4'>
      <Row label={strings.audio.enhanceVoice}>
        <Switch
          aria-label={strings.audio.enhanceVoice}
          checked={clip.enhanceVoice === true}
          onCheckedChange={(enabled) =>
            edit((project) =>
              setAudioClipEnhanceVoice(project, clip.id, enabled)
            )
          }
        />
      </Row>
      <NoiseSlider
        value={live.noiseReduction ?? 0}
        id={clip.id}
        change={setAudioClipNoiseReduction}
      />
      <Row label={strings.audio.isVoice}>
        <Switch
          aria-label={strings.audio.isVoice}
          checked={clip.voice === true}
          onCheckedChange={(enabled) =>
            edit((project) => setAudioClipVoice(project, clip.id, enabled))
          }
        />
      </Row>
      <Ducking clip={clip} live={live} />
    </div>
  )
}

function Ducking({ clip, live }: { clip: AudioClip; live: AudioClip }) {
  const duck = live.duck
  const status = useVoiceStatus()
  const hasVoices = useToolState(
    (state) => voiceWindows(state.project).length > 0
  )
  return (
    <>
      <Row label={strings.audio.duck}>
        <Switch
          aria-label={strings.audio.duck}
          checked={clip.duck !== undefined}
          onCheckedChange={(enabled) =>
            edit((project) =>
              setAudioClipDuck(project, clip.id, enabled ? {} : null)
            )
          }
        />
      </Row>
      {duck ? (
        <>
          <DuckSlider
            label={strings.audio.duckAmount}
            value={duck.amountDb}
            min={MIN_DUCK_DB}
            max={MAX_DUCK_DB}
            step={1}
            format={(value) => `−${Math.round(value)} dB`}
            change={(project, amountDb) =>
              setAudioClipDuck(project, clip.id, { amountDb })
            }
          />
          <DuckSlider
            label={strings.audio.duckAttack}
            value={duck.attackUs / 1e6}
            min={MIN_DUCK_ATTACK_US / 1e6}
            max={MAX_DUCK_ATTACK_US / 1e6}
            step={0.05}
            format={seconds}
            change={(project, value) =>
              setAudioClipDuck(project, clip.id, {
                attackUs: Math.round(value * 1e6),
              })
            }
          />
          <DuckSlider
            label={strings.audio.duckRelease}
            value={duck.releaseUs / 1e6}
            min={MIN_DUCK_RELEASE_US / 1e6}
            max={MAX_DUCK_RELEASE_US / 1e6}
            step={0.05}
            format={seconds}
            change={(project, value) =>
              setAudioClipDuck(project, clip.id, {
                releaseUs: Math.round(value * 1e6),
              })
            }
          />
          <p role='status' className='text-sm text-muted-foreground'>
            {status === 'listening'
              ? strings.audio.duckListening
              : status === 'failed'
                ? strings.audio.duckFailed
                : hasVoices
                  ? ''
                  : strings.audio.duckNoVoices}
          </p>
        </>
      ) : null}
    </>
  )
}

function NoiseSlider({
  value,
  id,
  change,
}: {
  value: number
  id: string
  change: (project: Project, id: string, amount: number) => Project
}) {
  return (
    <div className='flex flex-col gap-1.5'>
      <span className='text-xs font-medium text-muted-foreground'>
        {strings.audio.noiseReduction}
      </span>
      <LiveSlider
        label={strings.audio.noiseReduction}
        value={value}
        min={0}
        max={1}
        step={0.01}
        format={percent}
        change={(project, amount) => change(project, id, amount)}
      />
    </div>
  )
}

function DuckSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  change,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  format: (value: number) => string
  change: Parameters<typeof LiveSlider>[0]['change']
}) {
  return (
    <div className='flex flex-col gap-1.5'>
      <span className='text-xs font-medium text-muted-foreground'>{label}</span>
      <LiveSlider
        label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        format={format}
        change={change}
      />
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className='flex items-center justify-between gap-3'>
      <span className='text-sm'>{label}</span>
      {children}
    </div>
  )
}

const percent = (value: number) => `${Math.round(value * 100)}%`
const seconds = (value: number) => `${value.toFixed(2)} s`
