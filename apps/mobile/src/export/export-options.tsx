import {
  estimateExportBytes,
  EXPORT_QUALITIES,
  exportVideoBitrate,
  frameRateHint,
  gifSize,
  projectEndUs,
  resolutionHint,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text } from 'react-native'
import { SteppedSlider } from '@/components/ui/stepped-slider'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { locale, strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { Option } from './export-option'
import { useExportSettings } from './export-settings'
import { createFormatBytes } from './format-bytes'

type ExportState = ReturnType<typeof useExportSettings>['state']

const formatBytes = createFormatBytes(locale)

const megabits = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })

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
        megabits.format(
          exportVideoBitrate(state.settings, projectEndUs(state.project)) /
            1_000_000
        )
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
  const size = formatBytes(estimateExportBytes(state.project, state.settings))
  return (
    <Text style={styles.summary}>
      {state.kind === 'video'
        ? strings.export.videoSummary(summaryFormat(state), size)
        : strings.export.summary(summaryFormat(state), size)}
    </Text>
  )
}

const summaryFormat = (state: ExportState) => {
  const settings = state.settings
  if (state.kind === 'gif') {
    const size = gifSize(state.project.canvas, settings.gif.width)
    return `GIF ${size.width}×${size.height}`
  }
  if (state.kind === 'audio')
    return strings.export.audioContainers[settings.audioContainer]
  if (state.kind === 'fcpxml') return strings.export.formats.fcpxml
  return `${settings.resolution.width}×${settings.resolution.height}`
}

const CODEC_LABELS = { h264: 'H.264', hevc: 'HEVC' }

const useStyles = createStyles((colors) => ({
  summary: {
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    textAlign: 'center',
    color: colors.mutedForeground,
    fontSize: 13,
  },
}))
