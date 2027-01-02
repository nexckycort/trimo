import {
  estimateExportBytes,
  EXPORT_QUALITIES,
  exportVideoBitrate,
  frameRateHint,
  gifSize,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import { SteppedSlider } from '@/components/ui/stepped-slider'
import { locale, strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { CardDivider } from './export-card'
import { ChoiceToggle, Option } from './export-option'
import { useExportSettings } from './export-settings'
import { createFormatBytes } from './format-bytes'

type ExportState = ReturnType<typeof useExportSettings>['state']

const formatBytes = createFormatBytes(locale)

const megabits = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })

export function ResolutionOption() {
  const { state, actions, meta } = useExportSettings()
  const selected = state.settings.resolution
  return (
    <Option label={strings.export.resolution}>
      <SteppedSlider
        labelPlacement='centered'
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
        labelPlacement='centered'
        labels={meta.frameRates.map(strings.export.fps)}
        index={meta.frameRates.indexOf(selected)}
        accessibilityLabel={strings.export.frameRate}
        onIndexChange={(index) => {
          const fps = meta.frameRates[index]
          if (fps) actions.prefer({ fps })
        }}
      />
    </Option>
  )
}

export function QualityOption() {
  const { state, actions, meta } = useExportSettings()
  return (
    <Option
      label={strings.export.quality}
      hint={strings.export.qualityHints[state.settings.quality]}
      value={strings.export.bitrate(
        megabits.format(
          exportVideoBitrate(state.settings, meta.durationUs) / 1_000_000
        )
      )}
    >
      <SteppedSlider
        labelPlacement='centered'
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
    <>
      <Option
        label={strings.export.codec}
        hint={strings.export.codecHints[state.settings.codec]}
      >
        <ChoiceToggle
          label={strings.export.codec}
          value={state.settings.codec}
          options={meta.codecs}
          textOf={(codec) => CODEC_LABELS[codec]}
          onChange={(codec) => actions.prefer({ codec })}
        />
      </Option>
      <CardDivider />
    </>
  )
}

export function ExportSummary() {
  const styles = useStyles()
  const { state } = useExportSettings()
  const size = formatBytes(estimateExportBytes(state.project, state.settings))
  return (
    <View style={styles.summary}>
      <Text style={styles.estimate}>{strings.export.estimatedSize(size)}</Text>
      <Text style={styles.format}>{summaryFormat(state)}</Text>
    </View>
  )
}

const summaryFormat = (state: ExportState) => {
  const settings = state.settings
  if (state.kind === 'gif') {
    const size = gifSize(state.project.canvas, settings.gif.width)
    return `GIF ${size.width} × ${size.height}`
  }
  if (state.kind === 'audio')
    return strings.export.audioContainers[settings.audioContainer]
  if (state.kind === 'fcpxml') return strings.export.formats.fcpxml
  return `${settings.resolution.width} × ${settings.resolution.height}`
}

const CODEC_LABELS = { h264: 'H.264', hevc: 'HEVC' }

const useStyles = createStyles((colors) => ({
  summary: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
  },
  estimate: {
    textAlign: 'center',
    color: colors.foreground,
    fontSize: 17,
    fontWeight: '700',
  },
  format: { color: colors.mutedForeground, fontSize: 14 },
}))
