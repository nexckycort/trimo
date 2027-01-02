import { projectHasAudio } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { ScrollView, Text, View } from 'react-native'
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsTriggerText,
} from '@/components/ui/tabs'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { ChoiceToggle, Option } from './export-option'
import { useExportSettings } from './export-settings'

const copy = strings.export

export function FormatTabs() {
  const styles = useStyles()
  const { state, actions, meta } = useExportSettings()
  return (
    <View>
      <Tabs
        value={state.kind}
        onValueChange={(value) => {
          const format = meta.formats.find((item) => item === value)
          if (format) actions.prefer({ format })
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps='handled'
          style={styles.tabs}
        >
          <TabsList variant='accent'>
            {meta.formats.map((format) => (
              <TabsTrigger
                key={format}
                value={format}
                disabled={format === 'audio' && !meta.canExportAudio}
              >
                <TabsTriggerText>{copy.formats[format]}</TabsTriggerText>
              </TabsTrigger>
            ))}
          </TabsList>
        </ScrollView>
      </Tabs>
      {meta.canExportAudio || !meta.formats.includes('audio') ? null : (
        <Text style={[styles.note, styles.tabsNote]}>
          {projectHasAudio(state.project)
            ? copy.audioOnlyNeedsNormalSpeed
            : copy.audioOnlyNoAudio}
        </Text>
      )}
    </View>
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
      <ChoiceToggle
        label={copy.audioContainer}
        value={container}
        options={['m4a', 'wav'] as const}
        textOf={(item) => copy.audioContainers[item]}
        onChange={(audioContainer) => actions.prefer({ audioContainer })}
      />
    </Option>
  )
}

export function FcpxmlNote() {
  const styles = useStyles()
  return <Text style={styles.note}>{copy.fcpxmlNote}</Text>
}

const useStyles = createStyles((colors) => ({
  tabs: { flexGrow: 0 },
  note: { color: colors.mutedForeground, fontSize: 14 },
  tabsNote: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },
}))
