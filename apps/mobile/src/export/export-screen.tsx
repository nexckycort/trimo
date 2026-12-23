import { afterGain } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Stack, useNavigation, useRouter } from 'expo-router'
import type { NativeStackNavigationProp } from 'expo-router/native-stack'
import * as Sharing from 'expo-sharing'
import { SymbolView } from 'expo-symbols'
import { useEffect, useState } from 'react'
import { Alert, Platform, Pressable, Text, View } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Progress } from '@/components/ui/progress'
import { locale, strings } from '@/i18n/strings'
import { readable } from '@/shell/layout'
import { createStyles, useColors } from '@/theme/use-theme'
import { type ExportContainer, fileKind } from './export-files'
import { type ExportJob, useExportJob } from './export-job'
import { fallbackResolutions } from './fallback-resolutions'
import { PrimaryButton, SecondaryButton } from './sheet-button'
import {
  type ExportPhase,
  type OutputFile,
  type SavedExport,
  useExport,
} from './use-export'

export function ExportScreen() {
  const job = useExportJob((state) => state.job)
  if (!job) return null
  return <ExportRun job={job} />
}

function ExportRun({ job }: { job: ExportJob }) {
  const styles = useStyles()
  const colors = useColors()
  const { back } = useRouter()
  const opened = useSheetOpened()
  const exporter = useExport(job, opened)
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
        <ExportSaved saved={exporter.phase.saved} onDone={() => back()} />
      ) : null}
      {exporter.phase.tag === 'Failed' ? (
        <ExportFailed
          job={job}
          failure={exporter.phase}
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
  saved,
  onDone,
}: {
  saved: SavedExport
  onDone: () => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const copy = SAVED[saved.container]
  const [main, ...extras] = saved.files
  const loudness = saved.loudness
    ? afterGain(saved.loudness, saved.loudness.gainDb).integratedLufs
    : null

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
          tintColor={colors.tint}
        />
        <Text style={styles.status}>{copy.title}</Text>
        {loudness === null ? null : (
          <Text style={styles.hint} testID='export-loudness'>
            {strings.export.loudnessResult(lufs.format(loudness))}
          </Text>
        )}
      </View>
      {extras.length > 0 ? (
        <View style={styles.extras}>
          {extras.map((file) => (
            <SecondaryButton
              key={file.uri}
              label={strings.export.shareFile(file.type)}
              onPress={() => share(file, strings.export.shareSubtitlesTitle)}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        {main ? (
          <SecondaryButton
            label={strings.export.share}
            onPress={() => share(main, copy.shareTitle)}
          />
        ) : null}
        <PrimaryButton label={strings.export.done} onPress={onDone} />
      </View>
    </View>
  )
}

const share = (file: OutputFile, dialogTitle: string) => {
  const kind = fileKind(file.type)
  return Sharing.shareAsync(file.uri, {
    mimeType: kind.mimeType,
    UTI: kind.UTI,
    dialogTitle,
  }).catch((error: unknown) =>
    Alert.alert(
      strings.export.shareFailed,
      error instanceof Error ? error.message : String(error)
    )
  )
}

function ExportFailed({
  job,
  failure,
  onRetry,
  onClose,
}: {
  job: ExportJob
  failure: Extract<ExportPhase, { tag: 'Failed' }>
  onRetry: () => void
  onClose: () => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const fallbacks = failure.lowerResolutionMayHelp
    ? fallbackResolutions(job.project, job.settings)
    : []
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
        <Text style={styles.error}>{failure.message}</Text>
        {failure.cause ? (
          <Text
            style={styles.hint}
            numberOfLines={4}
            testID='export-error-cause'
          >
            {failure.cause}
          </Text>
        ) : null}
        {fallbacks.length > 0 ? (
          <Text style={styles.hint}>
            {strings.export.lowerResolution(job.settings.resolution.label)}
          </Text>
        ) : null}
      </View>
      {fallbacks.length > 0 ? (
        <View style={styles.actions}>
          {fallbacks.map((resolution) => (
            <SecondaryButton
              key={resolution.label}
              label={strings.export.exportAt(resolution.label)}
              onPress={() =>
                useExportJob.setState({
                  job: { ...job, settings: { ...job.settings, resolution } },
                })
              }
            />
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        <SecondaryButton label={strings.common.close} onPress={onClose} />
        <PrimaryButton label={strings.export.tryAgain} onPress={onRetry} />
      </View>
    </View>
  )
}

const lufs = new Intl.NumberFormat(locale, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const audioSaved = {
  title:
    Platform.OS === 'android'
      ? strings.export.savedToDownloads
      : strings.export.audioReady,
  shareTitle: strings.export.shareAudioTitle,
}

const SAVED: Record<ExportContainer, { title: string; shareTitle: string }> = {
  mp4: { title: strings.export.saved, shareTitle: strings.export.shareTitle },
  gif: {
    title: strings.export.savedGif,
    shareTitle: strings.export.shareGifTitle,
  },
  m4a: audioSaved,
  wav: audioSaved,
  fcpxml: {
    title: strings.export.fcpxmlReady,
    shareTitle: strings.export.shareFcpxmlTitle,
  },
}

const useSheetOpened = () => {
  const navigation =
    useNavigation<
      NativeStackNavigationProp<Record<string, object | undefined>>
    >()
  const [opened, setOpened] = useState(false)
  useEffect(
    () => navigation.addListener('transitionEnd', () => setOpened(true)),
    [navigation]
  )
  return opened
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
  extras: { gap: Spacing.sm },
  status: { color: colors.foreground, fontSize: 17, fontWeight: '600' },
  hint: { color: colors.mutedForeground, fontSize: 13 },
  result: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  error: { color: colors.mutedForeground, fontSize: 14, textAlign: 'center' },
}))
