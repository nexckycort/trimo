import { Spacing } from '@trimo/theme'
import { Stack, useRouter } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { SymbolView } from 'expo-symbols'
import { Alert, Platform, Pressable, Text, View } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { ExportVideoResult } from 'trimo-engine'
import { Progress } from '@/components/ui/progress'
import { strings } from '@/i18n/strings'
import { readable } from '@/shell/layout'
import { createStyles, useColors } from '@/theme/use-theme'
import { type ExportJob, useExportJob } from './export-job'
import { PrimaryButton, SecondaryButton } from './sheet-button'
import { useExport } from './use-export'

export function ExportScreen() {
  const job = useExportJob((state) => state.job)
  if (!job) return null
  return <ExportRun job={job} />
}

function ExportRun({ job }: { job: ExportJob }) {
  const styles = useStyles()
  const colors = useColors()
  const { back } = useRouter()
  const exporter = useExport(job)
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
            onPress={() => back()}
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
      {exporter.phase.tag === 'Waiting' ? (
        <ExportWaiting onCancel={() => back()} />
      ) : null}
      {exporter.phase.tag === 'Exporting' ? (
        <ExportProgress progress={exporter.progress} onCancel={() => back()} />
      ) : null}
      {exporter.phase.tag === 'Saved' ? (
        <ExportSaved
          result={exporter.phase.result}
          saved={SAVED[exporter.phase.media]}
          onDone={() => back()}
        />
      ) : null}
      {exporter.phase.tag === 'Failed' ? (
        <ExportFailed
          message={exporter.phase.message}
          onRetry={exporter.retry}
          onClose={() => back()}
        />
      ) : null}
    </SafeAreaView>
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

function ExportWaiting({ onCancel }: { onCancel: () => void }) {
  const styles = useStyles()
  return (
    <View style={styles.body}>
      <Text style={styles.hint} accessibilityLiveRegion='polite'>
        {strings.stabilize.waiting}
      </Text>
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
  sheet: { ...readable, backgroundColor: colors.background },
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
