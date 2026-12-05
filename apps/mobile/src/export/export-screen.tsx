import type { ExportSettings, Project } from '@trimo/core'
import { Stack, useRouter } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { SymbolView } from 'expo-symbols'
import { Alert, Platform, Pressable, Text, View } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { ExportVideoResult } from 'trimo-engine'
import { Progress } from '@/components/ui/progress'
import { Spacing } from '@/constants/theme'
import { useProject } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import {
  AudioOnlyOption,
  CodecOption,
  ExportSummary,
  FrameRateOption,
  QualityOption,
  ResolutionOption,
  VideoOptions,
} from './export-options'
import { ExportSettingsProvider, useExportSettings } from './export-settings'
import { PrimaryButton, SecondaryButton } from './sheet-button'
import { useExport } from './use-export'

export function ExportScreen() {
  const styles = useStyles()
  const colors = useColors()
  const router = useRouter()
  const project = useProject()
  const exporter = useExport()
  const exporting = exporter.phase.tag === 'Exporting'

  return (
    <SafeAreaView style={styles.sheet} edges={['bottom']}>
      <Stack.Screen options={{ gestureEnabled: !exporting }} />
      <View style={styles.header}>
        <Text style={styles.title}>{strings.export.title}</Text>
        {exporting ? null : (
          <Pressable
            accessibilityRole='button'
            accessibilityLabel={strings.common.close}
            onPress={() => router.back()}
            hitSlop={12}
          >
            <SymbolView
              name={{ ios: 'xmark', android: 'close', web: 'close' }}
              size={18}
              tintColor={colors.mutedForeground}
            />
          </Pressable>
        )}
      </View>
      {exporter.phase.tag === 'Idle' ? (
        <ExportSettingsProvider project={project}>
          <View style={styles.body}>
            <AudioOnlyOption />
            <VideoOptions>
              <ResolutionOption />
              <FrameRateOption />
              <CodecOption />
              <QualityOption />
            </VideoOptions>
            <ExportSummary />
            <View style={styles.actions}>
              <ExportButton onExport={exporter.start} />
            </View>
          </View>
        </ExportSettingsProvider>
      ) : null}
      {exporter.phase.tag === 'Exporting' ? (
        <ExportProgress
          progress={exporter.progress}
          onCancel={exporter.cancel}
        />
      ) : null}
      {exporter.phase.tag === 'Saved' ? (
        <ExportSaved
          result={exporter.phase.result}
          saved={SAVED[exporter.phase.media]}
          onDone={() => router.back()}
        />
      ) : null}
      {exporter.phase.tag === 'Failed' ? (
        <ExportFailed
          message={exporter.phase.message}
          onRetry={exporter.reset}
          onClose={() => router.back()}
        />
      ) : null}
    </SafeAreaView>
  )
}

function ExportButton({
  onExport,
}: {
  onExport: (project: Project, settings: ExportSettings) => void
}) {
  const { state } = useExportSettings()
  return (
    <PrimaryButton
      label={strings.export.title}
      onPress={() => onExport(state.project, state.settings)}
    />
  )
}

function ExportProgress({
  progress,
  onCancel,
}: {
  progress: SharedValue<number>
  onCancel: () => void
}) {
  const styles = useStyles()
  return (
    <View style={styles.body}>
      <Progress value={progress} label={strings.export.exporting} />
      <Text style={styles.hint}>{strings.export.keepOpen}</Text>
      <View style={styles.actions}>
        <SecondaryButton label={strings.common.cancel} onPress={onCancel} />
      </View>
    </View>
  )
}

function ExportSaved({
  result,
  saved,
  onDone,
}: {
  result: ExportVideoResult
  saved: (typeof SAVED)[keyof typeof SAVED]
  onDone: () => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const share = () =>
    Sharing.shareAsync(result.fileUri, {
      mimeType: saved.mimeType,
      UTI: saved.UTI,
      dialogTitle: saved.shareTitle,
    }).catch((error: unknown) =>
      Alert.alert(
        strings.export.shareFailed,
        error instanceof Error ? error.message : String(error)
      )
    )

  return (
    <View style={styles.body}>
      <View style={styles.result}>
        <SymbolView
          name={{
            ios: 'checkmark.circle.fill',
            android: 'check_circle',
            web: 'check_circle',
          }}
          size={44}
          tintColor={colors.primary}
        />
        <Text style={styles.status}>{saved.title}</Text>
      </View>
      <View style={styles.actions}>
        <SecondaryButton label={strings.export.share} onPress={share} />
        <PrimaryButton label={strings.export.done} onPress={onDone} />
      </View>
    </View>
  )
}

function ExportFailed({
  message,
  onRetry,
  onClose,
}: {
  message: string
  onRetry: () => void
  onClose: () => void
}) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <View style={styles.body}>
      <View style={styles.result}>
        <SymbolView
          name={{
            ios: 'exclamationmark.triangle.fill',
            android: 'error',
            web: 'error',
          }}
          size={40}
          tintColor={colors.destructive}
        />
        <Text style={styles.status}>{strings.export.failed}</Text>
        <Text style={styles.error}>{message}</Text>
      </View>
      <View style={styles.actions}>
        <SecondaryButton label={strings.common.close} onPress={onClose} />
        <PrimaryButton label={strings.export.tryAgain} onPress={onRetry} />
      </View>
    </View>
  )
}

const SAVED = {
  video: {
    title: strings.export.saved,
    shareTitle: strings.export.shareTitle,
    mimeType: 'video/mp4',
    UTI: 'public.mpeg-4',
  },
  audio: {
    title:
      Platform.OS === 'android'
        ? strings.export.savedToDownloads
        : strings.export.audioReady,
    shareTitle: strings.export.shareAudioTitle,
    mimeType: 'audio/mp4',
    UTI: 'public.mpeg-4-audio',
  },
}

const useStyles = createStyles((colors) => ({
  sheet: { backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
  },
  title: { color: colors.foreground, fontSize: 20, fontWeight: '700' },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  actions: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.sm },
  status: { color: colors.foreground, fontSize: 17, fontWeight: '600' },
  hint: { color: colors.mutedForeground, fontSize: 13 },
  result: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  error: { color: colors.mutedForeground, fontSize: 14, textAlign: 'center' },
}))
