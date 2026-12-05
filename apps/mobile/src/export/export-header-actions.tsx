import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { Spacing } from '@/constants/theme'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useExportJob } from './export-job'
import { useExportSettings } from './export-settings'

export function ExportHeaderActions() {
  const styles = useStyles()
  const { push } = useRouter()
  const { playing, pause } = useTool()
  const { state, actions, meta } = useExportSettings()
  const disabled = !meta.canExport
  const value = state.settings.audioOnly
    ? strings.export.audio
    : state.settings.resolution.label

  const startExport = async () => {
    actions.setOpen(false)
    if (playing.get()) await pause()
    useExportJob.setState({
      job: { project: state.project, settings: state.settings },
    })
    push('/editor/export')
  }

  return (
    <View style={styles.actions}>
      <Button
        variant='secondary'
        size='sm'
        testID='export-settings'
        accessibilityLabel={strings.export.settings(value)}
        accessibilityState={{ disabled, expanded: state.open }}
        disabled={disabled}
        onPress={() => actions.setOpen(!state.open)}
      >
        <ButtonText>{value}</ButtonText>
        <ButtonIcon name={state.open ? COLLAPSE : EXPAND} />
      </Button>
      <Button
        size='sm'
        testID='export-start'
        accessibilityLabel={strings.editor.export}
        disabled={disabled}
        onPress={startExport}
      >
        <ButtonText>{strings.editor.export}</ButtonText>
      </Button>
    </View>
  )
}

const EXPAND = {
  ios: 'chevron.down',
  android: 'keyboard_arrow_down',
  web: 'keyboard_arrow_down',
} as const

const COLLAPSE = {
  ios: 'chevron.up',
  android: 'keyboard_arrow_up',
  web: 'keyboard_arrow_up',
} as const

const useStyles = createStyles(() => ({
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
}))
