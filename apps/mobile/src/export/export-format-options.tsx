import { EXPORT_FORMATS, projectHasAudio } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text } from 'react-native'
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

export function FormatOption() {
  const styles = useStyles()
  const { state, actions, meta } = useExportSettings()
  return (
    <Option label={copy.format} hint={copy.formatHints[state.kind]}>
      <ChoiceRow>
        <ToggleGroup
          type='single'
          value={state.kind}
          accessibilityLabel={copy.format}
          onValueChange={(value) => {
            const format = EXPORT_FORMATS.find((item) => item === value)
            if (format) actions.prefer({ format })
          }}
        >
          {EXPORT_FORMATS.map((format) => (
            <ToggleGroupItem
              key={format}
              value={format}
              disabled={format === 'audio' && !meta.canExportAudio}
              accessibilityLabel={copy.formats[format]}
            >
              <ToggleGroupItemText>{copy.formats[format]}</ToggleGroupItemText>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </ChoiceRow>
      {meta.canExportAudio ? null : (
        <Text style={styles.note}>
          {projectHasAudio(state.project)
            ? copy.audioOnlyNeedsNormalSpeed
            : copy.audioOnlyNoAudio}
        </Text>
      )}
    </Option>
  )
}

export function AudioContainerOption() {
  const { state, actions } = useExportSettings()
  const container = state.settings.audioContainer
  return (
    <Option
      label={copy.audioContainer}
      hint={copy.audioContainerHints[container]}
    >
      <ToggleGroup
        type='single'
        value={container}
        accessibilityLabel={copy.audioContainer}
        onValueChange={(value) => {
          if (value === 'm4a' || value === 'wav')
            actions.prefer({ audioContainer: value })
        }}
      >
        {(['m4a', 'wav'] as const).map((item) => (
          <ToggleGroupItem
            key={item}
            value={item}
            accessibilityLabel={copy.audioContainers[item]}
          >
            <ToggleGroupItemText>
              {copy.audioContainers[item]}
            </ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Option>
  )
}

export function FcpxmlNote() {
  const styles = useStyles()
  return <Text style={styles.note}>{copy.fcpxmlNote}</Text>
}

const useStyles = createStyles((colors) => ({
  note: {
    color: colors.mutedForeground,
    fontSize: 13,
    marginTop: Spacing.xs,
  },
}))
