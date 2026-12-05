import {
  estimateExportBytes,
  EXPORT_QUALITIES,
  projectHasAudio,
} from '@trimo/core'
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { Spacing } from '@/constants/theme'
import { locale, strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useExportSettings } from './export-settings'
import { createFormatBytes } from './format-bytes'

const formatBytes = createFormatBytes(locale)

export function AudioOnlyOption() {
  const styles = useStyles()
  const { state, actions, meta } = useExportSettings()
  return (
    <View style={styles.switchRow}>
      <View style={styles.switchText}>
        <Text style={styles.switchLabel}>{strings.export.audioOnly}</Text>
        <Text style={styles.meta}>
          {meta.canExportAudio
            ? strings.export.audioOnlyHint
            : projectHasAudio(state.project)
              ? strings.export.audioOnlyNeedsNormalSpeed
              : strings.export.audioOnlyNoAudio}
        </Text>
      </View>
      <Switch
        checked={state.settings.audioOnly}
        disabled={!meta.canExportAudio}
        accessibilityLabel={strings.export.audioOnly}
        onCheckedChange={(audioOnly) => actions.update({ audioOnly })}
      />
    </View>
  )
}

export function VideoOptions({ children }: { children: ReactNode }) {
  const { state } = useExportSettings()
  if (state.settings.audioOnly) return null
  return <>{children}</>
}

export function ResolutionOption() {
  const { state, actions, meta } = useExportSettings()
  return (
    <Option label={strings.export.resolution}>
      <ToggleGroup
        type='single'
        value={state.settings.resolution.label}
        accessibilityLabel={strings.export.resolution}
        onValueChange={(label) => {
          const resolution = meta.resolutions.find(
            (item) => item.label === label
          )
          if (resolution) actions.update({ resolution })
        }}
      >
        {meta.resolutions.map((resolution) => (
          <ToggleGroupItem
            key={resolution.label}
            value={resolution.label}
            accessibilityLabel={resolution.label}
          >
            <ToggleGroupItemText>{resolution.label}</ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Option>
  )
}

export function FrameRateOption() {
  const { state, actions, meta } = useExportSettings()
  return (
    <Option label={strings.export.frameRate}>
      <ToggleGroup
        type='single'
        value={String(state.settings.fps)}
        accessibilityLabel={strings.export.frameRate}
        onValueChange={(fps) => actions.update({ fps: Number(fps) })}
      >
        {meta.frameRates.map((fps) => (
          <ToggleGroupItem
            key={fps}
            value={String(fps)}
            accessibilityLabel={strings.export.fps(fps)}
          >
            <ToggleGroupItemText>{strings.export.fps(fps)}</ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Option>
  )
}

export function CodecOption() {
  const { state, actions, meta } = useExportSettings()
  if (meta.codecs.length < 2) return null
  return (
    <Option label={strings.export.codec}>
      <ToggleGroup
        type='single'
        value={state.settings.codec}
        accessibilityLabel={strings.export.codec}
        onValueChange={(value) => {
          const codec = meta.codecs.find((item) => item === value)
          if (codec) actions.update({ codec })
        }}
      >
        {meta.codecs.map((codec) => (
          <ToggleGroupItem
            key={codec}
            value={codec}
            accessibilityLabel={strings.export.codecs[codec]}
          >
            <ToggleGroupItemText>{CODEC_LABELS[codec]}</ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Option>
  )
}

export function QualityOption() {
  const { state, actions } = useExportSettings()
  return (
    <Option label={strings.export.quality}>
      <ToggleGroup
        type='single'
        value={state.settings.quality}
        accessibilityLabel={strings.export.quality}
        onValueChange={(value) => {
          const quality = EXPORT_QUALITIES.find((item) => item === value)
          if (quality) actions.update({ quality })
        }}
      >
        {EXPORT_QUALITIES.map((quality) => (
          <ToggleGroupItem
            key={quality}
            value={quality}
            accessibilityLabel={strings.export.qualities[quality]}
          >
            <ToggleGroupItemText>
              {strings.export.qualities[quality]}
            </ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Option>
  )
}

export function ExportSummary() {
  const styles = useStyles()
  const { state } = useExportSettings()
  const settings = state.settings
  const size = formatBytes(estimateExportBytes(state.project, settings))
  return (
    <Text style={styles.meta}>
      {settings.audioOnly
        ? strings.export.audioSummary(size)
        : strings.export.videoSummary(
            `${settings.resolution.width}×${settings.resolution.height}`,
            size
          )}
    </Text>
  )
}

function Option({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles()
  return (
    <View style={styles.option}>
      <Label>{label}</Label>
      {children}
    </View>
  )
}

const CODEC_LABELS = { h264: 'H.264', hevc: 'HEVC' }

const useStyles = createStyles((colors) => ({
  option: { gap: Spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  switchText: { flex: 1, gap: 2 },
  switchLabel: { color: colors.foreground, fontSize: 16, fontWeight: '600' },
  meta: { color: colors.mutedForeground, fontSize: 13 },
}))
