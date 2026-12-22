import { Spacing } from '@trimo/theme'
import { Stack, useRouter } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { SymbolView } from 'expo-symbols'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'
import { type SharedValue, useDerivedValue } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Progress } from '@/components/ui/progress'
import { strings } from '@/i18n/strings'
import { readable } from '@/shell/layout'
import { createStyles, useColors } from '@/theme/use-theme'
import { PrimaryButton, SecondaryButton } from '../export/sheet-button'
import { formatBytes, totalBytes } from './compress-bytes'
import { CompressOptions } from './compress-options'
import {
  type CompressResult,
  useCompress,
  useCompressQueue,
} from './use-compress'

export function CompressScreen() {
  const styles = useStyles()
  const colors = useColors()
  const router = useRouter()
  const videos = useCompressQueue((state) => state.videos)
  const compressor = useCompress()
  const phase = compressor.phase
  const busy = phase.tag === 'Compressing'

  return (
    <SafeAreaView style={styles.sheet} edges={['bottom']}>
      <Stack.Screen options={{ gestureEnabled: !busy }} />
      <View style={styles.header}>
        <Text style={styles.title}>{strings.compress.title}</Text>
        {busy ? null : (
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
      <ScrollView key={phase.tag} nestedScrollEnabled style={styles.scroll}>
        {phase.tag === 'Idle' && videos.length > 0 ? (
          <CompressOptions
            videos={videos}
            onStart={(target) => void compressor.start(videos, target)}
          />
        ) : null}
        {phase.tag === 'Compressing' ? (
          <CompressProgress
            index={phase.index}
            total={videos.length}
            progress={compressor.progress}
            onCancel={compressor.cancel}
          />
        ) : null}
        {phase.tag === 'Done' ? (
          <CompressDone results={phase.results} onDone={() => router.back()} />
        ) : null}
        {phase.tag === 'Failed' ? (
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
              <Text style={styles.status}>{strings.compress.failed}</Text>
              <Text style={styles.hint}>{phase.message}</Text>
            </View>
            <View style={styles.actions}>
              <SecondaryButton
                label={strings.common.close}
                onPress={() => router.back()}
              />
              <PrimaryButton
                label={strings.export.tryAgain}
                onPress={compressor.reset}
              />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

function CompressProgress({
  index,
  total,
  progress,
  onCancel,
}: {
  index: number
  total: number
  progress: SharedValue<number>
  onCancel: () => void
}) {
  const styles = useStyles()
  const overall = useDerivedValue(
    () => (index + progress.get()) / Math.max(total, 1)
  )
  return (
    <View style={styles.body}>
      <Progress
        value={overall}
        label={strings.compress.progress(index + 1, total)}
      />
      <Text style={styles.hint}>{strings.export.keepOpen}</Text>
      <View style={styles.actions}>
        <SecondaryButton label={strings.common.cancel} onPress={onCancel} />
      </View>
    </View>
  )
}

function CompressDone({
  results,
  onDone,
}: {
  results: readonly CompressResult[]
  onDone: () => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const only = results.length === 1 ? results[0] : undefined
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
        <Text style={styles.status}>
          {strings.compress.saved(results.length)}
        </Text>
        <Text style={styles.hint}>
          {strings.compress.result(
            formatBytes(totalBytes(results.map((item) => item.beforeBytes))),
            formatBytes(totalBytes(results.map((item) => item.afterBytes)))
          )}
        </Text>
      </View>
      <View style={styles.actions}>
        {only ? (
          <SecondaryButton
            label={strings.export.share}
            onPress={() => void share(only.fileUri)}
          />
        ) : null}
        <PrimaryButton label={strings.export.done} onPress={onDone} />
      </View>
    </View>
  )
}

const share = (fileUri: string) =>
  Sharing.shareAsync(fileUri, {
    mimeType: 'video/mp4',
    UTI: 'public.mpeg-4',
    dialogTitle: strings.export.shareTitle,
  }).catch((error: unknown) =>
    Alert.alert(
      strings.export.shareFailed,
      error instanceof Error ? error.message : String(error)
    )
  )

const useStyles = createStyles((colors) => ({
  sheet: { ...readable, flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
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
  hint: { color: colors.mutedForeground, fontSize: 14, textAlign: 'center' },
  result: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
}))
