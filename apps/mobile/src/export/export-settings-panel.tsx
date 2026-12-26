import { Spacing } from '@trimo/theme'
import { ScrollView } from 'react-native'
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

export function ExportSettingsPanel({
  bottomInset = 0,
}: {
  bottomInset?: number
}) {
  const styles = useStyles()
  const { state, actions } = useExportSettings()
  return (
    <DropPanel open={state.open} onRequestClose={() => actions.setOpen(false)}>
      <ScrollView
        testID='export-settings-panel'
        bounces={false}
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Spacing.lg + bottomInset },
        ]}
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
        <ExportSummary />
      </ScrollView>
    </DropPanel>
  )
}

const useStyles = createStyles(() => ({
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    gap: Spacing.md,
  },
}))
