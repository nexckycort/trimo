import type { ExportSettings, Project } from '@trimo/core'
import { Stack, useRouter } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { SymbolView } from 'expo-symbols'
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { ExportVideoResult } from 'trimo-engine'
import { Colors, Spacing } from '@/constants/theme'
import { useProject } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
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
              tintColor={Colors.textSecondary}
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
          progress={exporter.phase.progress}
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
  progress: number
  onCancel: () => void
}) {
  const percent = Math.round(Math.min(Math.max(progress, 0), 1) * 100)
  return (
    <View style={styles.body}>
      <Text style={styles.status}>{strings.export.exporting(percent)}</Text>
      <View
        accessibilityRole='progressbar'
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={styles.track}
      >
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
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
          tintColor={Colors.primary}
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
          tintColor={Colors.destructive}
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

const styles = StyleSheet.create({
  sheet: { backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
  },
  title: { color: Colors.text, fontSize: 20, fontWeight: '700' },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  actions: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.sm },
  status: { color: Colors.text, fontSize: 17, fontWeight: '600' },
  hint: { color: Colors.textSecondary, fontSize: 13 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surfaceRaised,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: Colors.primary },
  result: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  error: { color: Colors.textSecondary, fontSize: 14, textAlign: 'center' },
})
