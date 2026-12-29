import { pendingStabilizations, usersOfMedia } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { Alert, Platform, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { refreshMissingMedia } from '@/editor/missing-media-store'
import {
  analyzeStabilization,
  useStabilization,
} from '@/editor/stabilize/stabilize-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { brandedProject } from './branding'
import { useExportJob } from './export-job'
import { useExportSettings } from './export-settings'

export function ExportHeaderActions() {
  const styles = useStyles()
  const { push } = useRouter()
  const { playing, pause } = useTool()
  const { state, actions, meta } = useExportSettings()
  const disabled = !meta.canExport
  const value =
    state.kind === 'video'
      ? state.settings.resolution.label
      : strings.export.formats[state.kind]

  const beginExport = async (waitForStabilization: boolean) => {
    actions.setOpen(false)
    if (playing.get()) await pause()
    useExportJob.setState({
      job: {
        project: await brandedProject(state.project, state.settings),
        settings: state.settings,
        waitForStabilization,
      },
    })
    push('/editor/export')
  }

  const startExport = async () => {
    const unavailable = await refreshMissingMedia(state.project.assets, true)
    const missing = usersOfMedia(state.project, unavailable)
    const local =
      usersOfMedia(
        state.project,
        unavailable.filter((uri) => uri.startsWith('file://'))
      ).length > 0
    if (missing.length > 0) {
      Alert.alert(
        local ? strings.export.localMissingTitle : strings.export.missingTitle,
        local
          ? strings.export.localMissingMessage
          : Platform.OS === 'ios'
            ? strings.editor.missingFromPhotos
            : strings.export.missingMessage(missing.length)
      )
      return
    }
    const pending =
      state.kind === 'video' || state.kind === 'gif'
        ? pendingStabilizations(state.project, useStabilization.getState())
        : []
    if (pending.length === 0) {
      void beginExport(false)
      return
    }
    Alert.alert(
      strings.stabilize.pendingTitle,
      strings.stabilize.pendingMessage(pending.length),
      [
        { text: strings.common.cancel, style: 'cancel' },
        {
          text: strings.stabilize.exportAnyway,
          onPress: () => void beginExport(false),
        },
        {
          text: strings.stabilize.wait,
          onPress: () => {
            pending.forEach((target) => analyzeStabilization(target.asset.id))
            void beginExport(true)
          },
        },
      ]
    )
  }

  return (
    <View style={styles.actions}>
      <Button
        variant='secondary'
        size='sm'
        testID='export-settings'
        accessibilityLabel={strings.export.settings(value)}
        accessibilityState={{ expanded: state.open }}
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
        onPress={() => void startExport()}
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
