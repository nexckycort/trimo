import {
  defaultExportResolution,
  type ExportResolution,
  exportResolutions,
  type Project,
} from '@trimo/core'
import { Stack, useRouter } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { ExportVideoResult } from 'trimo-engine'
import { Colors, Spacing } from '@/constants/theme'
import { useProject } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import { ResolutionList } from './resolution-list'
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
        <ExportSetup project={project} onExport={exporter.start} />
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

function ExportSetup({
  project,
  onExport,
}: {
  project: Project
  onExport: (project: Project, resolution: ExportResolution) => void
}) {
  const resolutions = exportResolutions(project)
  const fallback = defaultExportResolution(resolutions)
  const [label, setLabel] = useState(fallback.label)
  const selected =
    resolutions.find((resolution) => resolution.label === label) ?? fallback

  return (
    <View style={styles.body}>
      <ResolutionList
        project={project}
        resolutions={resolutions}
        selected={selected}
        onSelect={(resolution) => setLabel(resolution.label)}
      />
      <View style={styles.actions}>
        <PrimaryButton
          label={strings.export.title}
          onPress={() => onExport(project, selected)}
        />
      </View>
    </View>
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
  onDone,
}: {
  result: ExportVideoResult
  onDone: () => void
}) {
  const share = () =>
    Sharing.shareAsync(result.fileUri, {
      mimeType: 'video/mp4',
      UTI: 'public.mpeg-4',
      dialogTitle: strings.export.shareTitle,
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
        <Text style={styles.status}>{strings.export.saved}</Text>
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
