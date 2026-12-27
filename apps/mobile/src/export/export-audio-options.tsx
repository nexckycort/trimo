import {
  LOUDNESS_TARGETS,
  SUBTITLE_FORMATS,
  type SubtitleFormat,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useRef } from 'react'
import { View } from 'react-native'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { ChoiceRow, ChoiceToggle, SwitchOption, Option } from './export-option'
import { useExportSettings } from './export-settings'

const copy = strings.export

export function LoudnessOption() {
  const { state, actions } = useExportSettings()
  const loudness = state.settings.loudness
  return (
    <Option label={copy.loudness} hint={copy.loudnessHints[loudness]}>
      <ToggleGroup
        type='single'
        value={loudness}
        accessibilityLabel={copy.loudness}
        onValueChange={(value) => {
          const target = LOUDNESS_TARGETS.find((item) => item === value)
          if (target) actions.prefer({ loudness: target })
        }}
      >
        {LOUDNESS_TARGETS.map((target) => (
          <ToggleGroupItem
            key={target}
            value={target}
            accessibilityLabel={copy.loudnessHints[target]}
          >
            <ToggleGroupItemText>
              {copy.loudnessOptions[target]}
            </ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Option>
  )
}

type SubtitleChoice = 'srt' | 'vtt' | 'both'

const SUBTITLE_CHOICES: Record<SubtitleChoice, readonly SubtitleFormat[]> = {
  srt: ['srt'],
  vtt: ['vtt'],
  both: SUBTITLE_FORMATS,
}

const choiceOf = (formats: readonly SubtitleFormat[]): SubtitleChoice =>
  formats.length > 1 ? 'both' : formats[0] === 'vtt' ? 'vtt' : 'srt'

export function SubtitlesOption() {
  const styles = useStyles()
  const { state, actions, meta } = useExportSettings()
  const formats = state.settings.subtitles
  const selected = choiceOf(formats)
  const remembered = useRef(selected)
  return (
    <View style={styles.group}>
      <SwitchOption
        label={copy.subtitles}
        hint={meta.subtitlesAvailable ? copy.subtitlesHint : copy.subtitlesNone}
        checked={formats.length > 0}
        disabled={!meta.subtitlesAvailable}
        onChange={(checked) =>
          actions.prefer({
            subtitles: checked ? SUBTITLE_CHOICES[remembered.current] : [],
          })
        }
      />
      {formats.length > 0 ? (
        <Option label={copy.subtitleFormat} hint=''>
          <ChoiceRow>
            <ChoiceToggle
              label={copy.subtitleFormat}
              value={selected}
              options={['srt', 'vtt', 'both'] as const}
              textOf={(choice) => copy.subtitleFormats[choice]}
              onChange={(choice) => {
                remembered.current = choice
                actions.prefer({ subtitles: SUBTITLE_CHOICES[choice] })
              }}
            />
          </ChoiceRow>
        </Option>
      ) : null}
    </View>
  )
}

const useStyles = createStyles(() => ({
  group: { gap: Spacing.md },
}))
