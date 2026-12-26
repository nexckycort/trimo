import { Spacing } from '@trimo/theme'
import { ScrollView, View } from 'react-native'
import { DropPanel } from '@/components/ui/drop-panel'
import { createStyles } from '@/theme/use-theme'
import { LoudnessOption, SubtitlesOption } from './export-audio-options'
import { OutroOption, WatermarkOption } from './export-branding-options'
import {
  AudioContainerOption,
  FcpxmlNote,
  FormatOption,
} from './export-format-options'
import { GifFrameRateOption, GifWidthOption } from './export-gif-options'
import { ForKind } from './export-option'
import {
  CodecOption,
  ExportSummary,
  FrameRateOption,
  QualityOption,
  ResolutionOption,
} from './export-options'
import { useExportSettings } from './export-settings'
import { SizeLimitOption } from './export-size-option'

export function ExportSettingsPanel() {
  const styles = useStyles()
  const { state, actions } = useExportSettings()
  return (
    <DropPanel open={state.open} onRequestClose={() => actions.setOpen(false)}>
      <ScrollView
        testID='export-settings-panel'
        bounces={false}
        keyboardShouldPersistTaps='handled'
        style={styles.scroll}
        contentContainerStyle={styles.content}
      >
        <FormatOption />
        <ForKind kinds={['video']}>
          <ResolutionOption />
          <FrameRateOption />
          <QualityOption />
          <CodecOption />
          <SizeLimitOption />
        </ForKind>
        <ForKind kinds={['gif']}>
          <GifWidthOption />
          <GifFrameRateOption />
        </ForKind>
        <ForKind kinds={['audio']}>
          <AudioContainerOption />
        </ForKind>
        <ForKind kinds={['video', 'audio']}>
          <LoudnessOption />
          <SubtitlesOption />
        </ForKind>
        <ForKind kinds={['video']}>
          <WatermarkOption />
          <OutroOption />
        </ForKind>
        <ForKind kinds={['fcpxml']}>
          <FcpxmlNote />
        </ForKind>
      </ScrollView>
      <View style={styles.summary}>
        <ExportSummary />
      </View>
    </DropPanel>
  )
}

const useStyles = createStyles(() => ({
  scroll: { flexShrink: 1 },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  summary: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
}))
