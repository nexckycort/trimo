import { ScrollView } from 'react-native'
import { DropPanel } from '@/components/ui/drop-panel'
import { Spacing } from '@/constants/theme'
import { createStyles } from '@/theme/use-theme'
import {
  AudioOnlyOption,
  CodecOption,
  ExportSummary,
  FrameRateOption,
  QualityOption,
  ResolutionOption,
  VideoOptions,
} from './export-options'
import { useExportSettings } from './export-settings'

export function ExportSettingsPanel() {
  const styles = useStyles()
  const { state, actions } = useExportSettings()
  return (
    <DropPanel open={state.open} onRequestClose={() => actions.setOpen(false)}>
      <ScrollView
        testID='export-settings-panel'
        bounces={false}
        contentContainerStyle={styles.content}
      >
        <VideoOptions>
          <ResolutionOption />
          <FrameRateOption />
          <QualityOption />
          <CodecOption />
        </VideoOptions>
        <AudioOnlyOption />
        <ExportSummary />
      </ScrollView>
    </DropPanel>
  )
}

const useStyles = createStyles(() => ({
  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: Spacing.lg,
  },
}))
