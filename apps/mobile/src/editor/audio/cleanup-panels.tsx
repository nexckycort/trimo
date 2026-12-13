import {
  type AudioClip,
  MAX_DUCK_ATTACK_US,
  MAX_DUCK_DB,
  MAX_DUCK_RELEASE_US,
  MIN_DUCK_ATTACK_US,
  MIN_DUCK_DB,
  MIN_DUCK_RELEASE_US,
  setAudioClipDuck,
  setAudioClipEnhanceVoice,
  setAudioClipNoiseReduction,
  setAudioClipVoice,
  setClipEnhanceVoice,
  setClipNoiseReduction,
  voiceWindows,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/i18n/strings'
import { PanelMessage } from '../rough-cut/panel'
import { ParamSlider } from '../rough-cut/param-slider'
import {
  useSelectedAudioClip,
  useSelectedClip,
  useTool,
  useToolState,
} from '../tools/tool-context'
import { useVoiceStatus } from './use-voice-activity'

const formatPercent = (value: number) => {
  'worklet'
  return `${Math.round(value * 100)}%`
}

const formatDecibels = (value: number) => {
  'worklet'
  return `−${Math.round(value)} dB`
}

const formatSeconds = (value: number) => {
  'worklet'
  return `${value.toFixed(2)} s`
}

export function ClipCleanupPanel() {
  const clip = useSelectedClip()
  const { edit } = useTool()
  if (!clip) return null
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <CleanupControls
        enhanceVoice={clip.enhanceVoice === true}
        noiseReduction={clip.noiseReduction ?? 0}
        onEnhanceVoice={(enabled) =>
          edit((current) => setClipEnhanceVoice(current, clip.id, enabled))
        }
        onNoiseReduction={(amount) =>
          edit((current) => setClipNoiseReduction(current, clip.id, amount))
        }
      />
    </ScrollView>
  )
}

export function AudioCleanupPanel() {
  const clip = useSelectedAudioClip()
  const { edit } = useTool()
  if (!clip) return null
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <CleanupControls
        enhanceVoice={clip.enhanceVoice === true}
        noiseReduction={clip.noiseReduction ?? 0}
        onEnhanceVoice={(enabled) =>
          edit((current) => setAudioClipEnhanceVoice(current, clip.id, enabled))
        }
        onNoiseReduction={(amount) =>
          edit((current) =>
            setAudioClipNoiseReduction(current, clip.id, amount)
          )
        }
      />
      <SwitchRow
        label={strings.audio.isVoice}
        checked={clip.voice === true}
        onChange={(enabled) =>
          edit((current) => setAudioClipVoice(current, clip.id, enabled))
        }
      />
      <Ducking clip={clip} />
    </ScrollView>
  )
}

function CleanupControls({
  enhanceVoice,
  noiseReduction,
  onEnhanceVoice,
  onNoiseReduction,
}: {
  enhanceVoice: boolean
  noiseReduction: number
  onEnhanceVoice: (enabled: boolean) => void
  onNoiseReduction: (amount: number) => void
}) {
  return (
    <>
      <SwitchRow
        label={strings.audio.enhanceVoice}
        checked={enhanceVoice}
        onChange={onEnhanceVoice}
      />
      <ParamSlider
        label={strings.audio.noiseReduction}
        value={noiseReduction}
        min={0}
        max={1}
        step={0.01}
        format={formatPercent}
        onCommit={onNoiseReduction}
      />
    </>
  )
}

function Ducking({ clip }: { clip: AudioClip }) {
  const { edit } = useTool()
  const status = useVoiceStatus()
  const hasVoices = useToolState(
    (state) => voiceWindows(state.project).length > 0
  )
  const duck = clip.duck
  const set = (change: Parameters<typeof setAudioClipDuck>[2]) =>
    edit((current) => setAudioClipDuck(current, clip.id, change))
  return (
    <>
      <SwitchRow
        label={strings.audio.duck}
        checked={duck !== undefined}
        onChange={(enabled) => set(enabled ? {} : null)}
      />
      {duck ? (
        <>
          <ParamSlider
            label={strings.audio.duckAmount}
            value={duck.amountDb}
            min={MIN_DUCK_DB}
            max={MAX_DUCK_DB}
            step={1}
            format={formatDecibels}
            onCommit={(amountDb) => set({ amountDb })}
          />
          <ParamSlider
            label={strings.audio.duckAttack}
            value={duck.attackUs / 1_000_000}
            min={MIN_DUCK_ATTACK_US / 1_000_000}
            max={MAX_DUCK_ATTACK_US / 1_000_000}
            step={0.05}
            format={formatSeconds}
            onCommit={(seconds) =>
              set({ attackUs: Math.round(seconds * 1_000_000) })
            }
          />
          <ParamSlider
            label={strings.audio.duckRelease}
            value={duck.releaseUs / 1_000_000}
            min={MIN_DUCK_RELEASE_US / 1_000_000}
            max={MAX_DUCK_RELEASE_US / 1_000_000}
            step={0.05}
            format={formatSeconds}
            onCommit={(seconds) =>
              set({ releaseUs: Math.round(seconds * 1_000_000) })
            }
          />
          <VoiceNotice status={status} hasVoices={hasVoices} />
        </>
      ) : null}
    </>
  )
}

function VoiceNotice({
  status,
  hasVoices,
}: {
  status: 'listening' | 'failed' | 'ready'
  hasVoices: boolean
}) {
  if (status === 'listening')
    return <PanelMessage>{strings.audio.duckListening}</PanelMessage>
  if (status === 'failed')
    return <PanelMessage>{strings.audio.duckFailed}</PanelMessage>
  if (!hasVoices)
    return <PanelMessage>{strings.audio.duckNoVoices}</PanelMessage>
  return null
}

function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <View style={styles.switchRow}>
      <Label>{label}</Label>
      <Switch
        checked={checked}
        accessibilityLabel={label}
        onCheckedChange={onChange}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  body: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
})
