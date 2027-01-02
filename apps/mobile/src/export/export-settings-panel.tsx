import { Spacing } from '@trimo/theme'
import { type ReactNode, useState } from 'react'
import { ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { DropPanel } from '@/components/ui/drop-panel'
import { createStyles } from '@/theme/use-theme'
import { LoudnessOption, SubtitlesOption } from './export-audio-options'
import { AdvancedCard, CardDivider, ExportCard } from './export-card'
import {
  AudioContainerOption,
  FcpxmlNote,
  FormatTabs,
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

export function ExportSettingsPanel({ children }: { children?: ReactNode }) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { state, actions } = useExportSettings()
  return (
    <DropPanel open={state.open} onRequestClose={() => actions.setOpen(false)}>
      <FormatTabs />
      <ScrollView
        testID='export-settings-panel'
        bounces={false}
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <ForKind kinds={['video']}>
          <VideoOptions />
        </ForKind>
        <ForKind kinds={['gif']}>
          <ExportCard>
            <GifWidthOption />
            <GifFrameRateOption />
          </ExportCard>
        </ForKind>
        <ForKind kinds={['audio']}>
          <ExportCard>
            <AudioContainerOption />
            <LoudnessOption />
            <SubtitlesOption />
          </ExportCard>
        </ForKind>
        <ForKind kinds={['fcpxml']}>
          <ExportCard>
            <FcpxmlNote />
          </ExportCard>
        </ForKind>
        <ExportSummary />
        {children}
      </ScrollView>
    </DropPanel>
  )
}

function VideoOptions() {
  const [advanced, setAdvanced] = useState(false)
  return (
    <>
      {advanced ? null : (
        <ExportCard>
          <ResolutionOption />
          <FrameRateOption />
          <QualityOption />
        </ExportCard>
      )}
      <AdvancedCard open={advanced} onOpenChange={setAdvanced}>
        <CodecOption />
        <SizeLimitOption />
        <CardDivider />
        <LoudnessOption />
        <CardDivider />
        <SubtitlesOption />
      </AdvancedCard>
    </>
  )
}

const useStyles = createStyles(() => ({
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    gap: Spacing.lg,
  },
}))
