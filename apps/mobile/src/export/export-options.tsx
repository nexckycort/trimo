import {
  estimateExportBytes,
  EXPORT_QUALITIES,
  exportVideoBitrate,
  frameRateHint,
  projectHasAudio,
  resolutionHint,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { Label } from '@/components/ui/label'
import { SteppedSlider } from '@/components/ui/stepped-slider'
import { Switch } from '@/components/ui/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { locale, strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useExportSettings } from './export-settings'
import { createFormatBytes } from './format-bytes'

const formatBytes = createFormatBytes(locale)

const megabits = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })

export function AudioOnlyOption() {
  const styles = useStyles()
  const { state, actions, meta } = useExportSettings()
  return (
    <View style={styles.switchRow}>
      <View style={styles.switchText}>
        <Label>{strings.export.audioOnly}</Label>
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
        onCheckedChange={actions.setAudioOnly}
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
  const selected = state.settings.resolution
  return (
    <Option
      label={strings.export.resolution}
      hint={strings.export.resolutionHints[resolutionHint(selected.shortSide)]}
    >
      <SteppedSlider
        labels={meta.resolutions.map((resolution) => resolution.label)}
        index={meta.resolutions.findIndex(
          (resolution) => resolution.label === selected.label
        )}
        accessibilityLabel={strings.export.resolution}
        onIndexChange={(index) => {
          const resolution = meta.resolutions[index]
          if (resolution) actions.prefer({ shortSide: resolution.shortSide })
        }}
      />
    </Option>
  )
}

export function FrameRateOption() {
  const { state, actions, meta } = useExportSettings()
  const selected = state.settings.fps
  return (
    <Option
      label={strings.export.frameRate}
      hint={strings.export.frameRateHints[frameRateHint(selected)]}
    >
      <SteppedSlider
        labels={meta.frameRates.map(String)}
        index={meta.frameRates.indexOf(selected)}
        accessibilityLabel={strings.export.frameRate}
        accessibilityValueText={strings.export.fps(selected)}
        onIndexChange={(index) => {
          const fps = meta.frameRates[index]
          if (fps) actions.prefer({ fps })
        }}
      />
    </Option>
  )
}

export function QualityOption() {
  const { state, actions } = useExportSettings()
  return (
    <Option
      label={strings.export.quality}
      hint={strings.export.bitrate(
        megabits.format(exportVideoBitrate(state.settings) / 1_000_000)
      )}
    >
      <SteppedSlider
        labels={EXPORT_QUALITIES.map(
          (quality) => strings.export.qualities[quality]
        )}
        index={EXPORT_QUALITIES.indexOf(state.settings.quality)}
        accessibilityLabel={strings.export.quality}
        onIndexChange={(index) => {
          const quality = EXPORT_QUALITIES[index]
          if (quality) actions.prefer({ quality })
        }}
      />
    </Option>
  )
}

export function CodecOption() {
  const { state, actions, meta } = useExportSettings()
  if (meta.codecs.length < 2) return null
  return (
    <Option
      label={strings.export.codec}
      hint={strings.export.codecs[state.settings.codec]}
    >
      <ToggleGroup
        type='single'
        value={state.settings.codec}
        accessibilityLabel={strings.export.codec}
        onValueChange={(value) => {
          const codec = meta.codecs.find((item) => item === value)
          if (codec) actions.prefer({ codec })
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

export function ExportSummary() {
  const styles = useStyles()
  const { state } = useExportSettings()
  const settings = state.settings
  const size = formatBytes(estimateExportBytes(state.project, settings))
  return (
    <Text style={styles.summary}>
      {settings.audioOnly
        ? strings.export.audioSummary(size)
        : strings.export.videoSummary(
            `${settings.resolution.width}×${settings.resolution.height}`,
            size
          )}
    </Text>
  )
}

function Option({
  label,
  hint,
  children,
}: {
  label: string
  hint: string
  children: ReactNode
}) {
  const styles = useStyles()
  return (
    <View>
      <View style={styles.heading}>
        <Label>{label}</Label>
        <Text style={styles.hint} numberOfLines={2}>
          {hint}
        </Text>
      </View>
      {children}
    </View>
  )
}

const CODEC_LABELS = { h264: 'H.264', hevc: 'HEVC' }

const useStyles = createStyles((colors) => ({
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.md,
    marginBottom: Spacing.xs,
  },
  hint: {
    flex: 1,
    textAlign: 'right',
    color: colors.mutedForeground,
    fontSize: 13,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  switchText: { flex: 1, gap: 2 },
  meta: { color: colors.mutedForeground, fontSize: 13 },
  summary: {
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    textAlign: 'center',
    color: colors.mutedForeground,
    fontSize: 13,
  },
}))
