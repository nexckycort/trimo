import {
  LOUDNESS_TARGETS,
  SUBTITLE_FORMATS,
  type SubtitleFormat,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useRef } from 'react'
import { Text, View } from 'react-native'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { ChoiceRow, Option } from './export-option'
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
  const remembered = useRef<SubtitleChoice>('srt')
  return (
    <View style={styles.group}>
      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Label>{copy.subtitles}</Label>
          <Text style={styles.meta}>
            {meta.subtitlesAvailable ? copy.subtitlesHint : copy.subtitlesNone}
          </Text>
        </View>
        <Switch
          checked={formats.length > 0}
          disabled={!meta.subtitlesAvailable}
          accessibilityLabel={copy.subtitles}
          onCheckedChange={(checked) =>
            actions.prefer({
              subtitles: checked ? SUBTITLE_CHOICES[remembered.current] : [],
            })
          }
        />
      </View>
      {formats.length > 0 ? (
        <Option label={copy.subtitleFormat} hint=''>
          <ChoiceRow>
            <ToggleGroup
              type='single'
              value={choiceOf(formats)}
              accessibilityLabel={copy.subtitleFormat}
              onValueChange={(value) => {
                const choice = (['srt', 'vtt', 'both'] as const).find(
                  (item) => item === value
                )
                if (!choice) return
                remembered.current = choice
                actions.prefer({ subtitles: SUBTITLE_CHOICES[choice] })
              }}
            >
              {(['srt', 'vtt', 'both'] as const).map((choice) => (
                <ToggleGroupItem
                  key={choice}
                  value={choice}
                  accessibilityLabel={copy.subtitleFormats[choice]}
                >
                  <ToggleGroupItemText>
                    {copy.subtitleFormats[choice]}
                  </ToggleGroupItemText>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </ChoiceRow>
        </Option>
      ) : null}
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  group: { gap: Spacing.md },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  switchText: { flex: 1, gap: 2 },
  meta: { color: colors.mutedForeground, fontSize: 13 },
}))
