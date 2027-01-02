import {
  LOUDNESS_TARGETS,
  SUBTITLE_FORMATS,
  type SubtitleFormat,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { View } from 'react-native'
import { ButtonIcon } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuButton,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemText,
} from '@/components/ui/dropdown-menu'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemDetail,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { safeFileName, subtitleFile } from './export-files'
import { Option, OptionHeading } from './export-option'
import { useExportSettings } from './export-settings'
import { writeText } from './output-file'
import { share } from './share'

const copy = strings.export

export function LoudnessOption() {
  const { state, actions } = useExportSettings()
  return (
    <Option label={copy.loudness} hint={copy.loudnessHint}>
      <ToggleGroup
        type='single'
        variant='tile'
        value={state.settings.loudness}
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
            accessibilityLabel={`${copy.loudnessNames[target]}, ${copy.loudnessDetails[target]}`}
          >
            <ToggleGroupItemText>
              {copy.loudnessNames[target]}
            </ToggleGroupItemText>
            <ToggleGroupItemDetail>
              {copy.loudnessDetails[target]}
            </ToggleGroupItemDetail>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Option>
  )
}

export function SubtitlesOption() {
  const styles = useStyles()
  const { state, meta } = useExportSettings()
  const saveSubtitles = async (format: SubtitleFormat) => {
    const base = safeFileName(state.project.name, 'Trimo')
    await share(
      await writeText(subtitleFile(state.project, format, base)),
      copy.shareSubtitlesTitle
    )
  }
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <OptionHeading
          label={copy.subtitles}
          hint={
            meta.subtitlesAvailable ? copy.subtitlesHint : copy.subtitlesNone
          }
        />
      </View>
      <DropdownMenu>
        <DropdownMenuButton
          variant='secondary'
          size='icon'
          testID='export-subtitles'
          accessibilityLabel={copy.subtitles}
          disabled={!meta.subtitlesAvailable}
          style={styles.download}
        >
          <ButtonIcon name={DOWNLOAD} />
        </DropdownMenuButton>
        <DropdownMenuContent align='end'>
          {SUBTITLE_FORMATS.map((format) => (
            <DropdownMenuItem
              key={format}
              onSelect={() => void saveSubtitles(format)}
            >
              <DropdownMenuItemText>
                {copy.subtitleFormats[format]}
              </DropdownMenuItemText>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </View>
  )
}

const DOWNLOAD = {
  ios: 'square.and.arrow.down',
  android: 'download',
  web: 'download',
} as const

const useStyles = createStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  text: { flex: 1 },
  download: { borderRadius: 999, backgroundColor: colors.border },
}))
