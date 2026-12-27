import { Spacing } from '@trimo/theme'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSyncExternalStore } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { useProxies } from '@/editor/proxy-store'
import { createFormatBytes } from '@/export/format-bytes'
import { locale, strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { ShareProjectDialogs } from './share-project-dialogs'
import {
  type TransferActivity,
  type createTransferProgressStore,
  type TransferScreenState,
} from './transfer/transfer-state'
import { useTransferServer } from './transfer/use-transfer-server'
import { useShareProject } from './use-share-project'

const formatBytes = createFormatBytes(locale)

export function ConnectScreen() {
  const styles = useStyles()
  const params = useLocalSearchParams<{ projectId?: string }>()
  const projectId =
    typeof params.projectId === 'string' ? params.projectId : undefined
  const router = useRouter()
  const sharing = useShareProject()
  const server = useTransferServer(projectId)
  const ready = server.state._tag === 'Ready' ? server.state : null

  return (
    <ScrollView
      style={styles.safe}
      contentInsetAdjustmentBehavior='automatic'
      contentContainerStyle={styles.content}
    >
      <Text accessibilityRole='header' style={styles.title}>
        {strings.transfer.screenTitle}
      </Text>
      {server.state._tag === 'Starting' ? (
        <Text style={styles.status}>{strings.transfer.connecting}</Text>
      ) : null}
      {server.state._tag === 'NoNetwork' ||
      server.state._tag === 'StartFailed' ? (
        <View style={styles.block}>
          <Text style={styles.status}>
            {server.state._tag === 'NoNetwork'
              ? strings.transfer.noNetwork
              : strings.transfer.failed}
          </Text>
          <Button onPress={server.restart}>
            <ButtonText>{strings.transfer.retry}</ButtonText>
          </Button>
        </View>
      ) : null}
      {server.state._tag === 'Unsupported' ? (
        <Text style={styles.status}>{strings.transfer.unsupported}</Text>
      ) : null}
      {ready ? (
        <ReadyPanel
          state={ready}
          progress={server.progress}
          projectId={projectId}
          restart={server.restart}
          share={() => {
            if (projectId) void sharing.start(projectId)
          }}
          openProject={(id) =>
            router.replace({ pathname: '/editor/[id]', params: { id } })
          }
        />
      ) : null}
      <ShareProjectDialogs sharing={sharing} />
    </ScrollView>
  )
}

function ReadyPanel({
  state,
  progress,
  projectId,
  restart,
  share,
  openProject,
}: {
  state: Extract<TransferScreenState, { _tag: 'Ready' }>
  progress: ReturnType<typeof createTransferProgressStore>
  projectId?: string
  restart: () => void
  share: () => void
  openProject: (id: string) => void
}) {
  const styles = useStyles()
  const activity = state.activity
  return (
    <View style={styles.block}>
      <View style={styles.steps}>
        <Step number='1' text={strings.transfer.stepOpenEditor} />
        <Text selectable style={styles.editorAddress}>
          {strings.transfer.editorAddress}
        </Text>
        <Step number='2' text={strings.transfer.stepChooseDirection} />
        <Step number='3' text={strings.transfer.stepEnterCode} />
      </View>
      <Text
        accessibilityLabel={state.code}
        selectable
        testID='transfer-code'
        style={styles.code}
      >
        {state.code}
      </Text>
      <View style={styles.urlBlock}>
        <Text style={styles.muted}>{strings.transfer.urlHint}</Text>
        <Text selectable testID='transfer-url' style={styles.url}>
          {state.url}
        </Text>
      </View>
      {state.reconnecting ? (
        <Text style={styles.notice}>{strings.transfer.reconnecting}</Text>
      ) : null}
      {activity._tag === 'Idle' ? (
        <Text style={styles.status}>{strings.transfer.waiting}</Text>
      ) : null}
      <ActivityStatus activity={activity} progress={progress} />
      {state.networkHint ? (
        <View style={styles.hint}>
          <Text style={styles.muted}>{strings.transfer.networkHint}</Text>
          {projectId ? (
            <Button variant='outline' onPress={share}>
              <ButtonText>{strings.transfer.shareInstead}</ButtonText>
            </Button>
          ) : null}
        </View>
      ) : null}
      {activity._tag === 'Locked' ? (
        <View style={styles.block}>
          <Text testID='transfer-status' style={styles.status}>
            {strings.transfer.screenLocked}
          </Text>
          <Button onPress={restart}>
            <ButtonText>{strings.transfer.newCode}</ButtonText>
          </Button>
        </View>
      ) : null}
      {activity._tag === 'Received' ? (
        <View style={styles.block}>
          <PreviewStatus assetIds={activity.assetIds ?? []} />
          <Button
            testID='transfer-open-project'
            onPress={() => openProject(activity.projectId)}
          >
            <ButtonText>{strings.transfer.openProject}</ButtonText>
          </Button>
        </View>
      ) : null}
    </View>
  )
}

function Step({ number, text }: { number: string; text: string }) {
  const styles = useStyles()
  return (
    <View style={styles.step}>
      <Text style={styles.stepNumber}>{number}</Text>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  )
}

function ActivityStatus({
  activity,
  progress,
}: {
  activity: TransferActivity
  progress: ReturnType<typeof createTransferProgressStore>
}) {
  const styles = useStyles()
  if (activity._tag === 'Contacted')
    return (
      <Text testID='transfer-status' style={styles.status}>
        {strings.transfer.screenConnected}
      </Text>
    )
  if (activity._tag === 'Transferring')
    return <TransferProgress activity={activity} progress={progress} />
  if (activity._tag === 'Importing')
    return <Text style={styles.status}>{strings.transfer.importing}</Text>
  if (activity._tag === 'Received')
    return (
      <Text testID='transfer-status' style={styles.status}>
        {strings.transfer.received} {activity.name}
      </Text>
    )
  if (activity._tag === 'Sent')
    return (
      <Text testID='transfer-status' style={styles.status}>
        {strings.transfer.sent}
      </Text>
    )
  if (activity._tag === 'Failed')
    return <Text style={styles.status}>{failureMessage(activity.result)}</Text>
  return null
}

function TransferProgress({
  activity,
  progress,
}: {
  activity: Extract<TransferActivity, { _tag: 'Transferring' }>
  progress: ReturnType<typeof createTransferProgressStore>
}) {
  const styles = useStyles()
  const current = useSyncExternalStore(
    (listener) => progress.subscribe(activity.id, listener),
    () => progress.get(activity.id),
    () => progress.get(activity.id)
  )
  const value = current.total > 0 ? current.bytes / current.total : 0
  const label =
    activity.direction === 'download'
      ? strings.transfer.sending
      : strings.transfer.receiving
  return (
    <View style={styles.progressBlock}>
      <Text style={styles.status}>{label}</Text>
      {current.name ? <Text style={styles.muted}>{current.name}</Text> : null}
      <View
        accessibilityRole='progressbar'
        accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
        style={styles.track}
      >
        <View
          style={[styles.fill, { width: `${Math.min(100, value * 100)}%` }]}
        />
      </View>
      <Text style={styles.muted}>
        {formatBytes(current.bytes)} / {formatBytes(current.total)}
      </Text>
    </View>
  )
}

function PreviewStatus({ assetIds }: { assetIds: string[] }) {
  const styles = useStyles()
  const ready = useProxies(
    (state) => assetIds.filter((id) => id in state.uris).length
  )
  const value = assetIds.length > 0 ? ready / assetIds.length : 1
  return (
    <View style={styles.progressBlock}>
      <Text style={styles.status}>
        {strings.transfer.preparingPreviews(ready, assetIds.length)}
      </Text>
      <View
        accessibilityRole='progressbar'
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(value * 100),
        }}
        style={styles.track}
      >
        <View style={[styles.fill, { width: `${value * 100}%` }]} />
      </View>
    </View>
  )
}

const failureMessage = (result: string) => {
  if (result === 'Corrupt') return strings.projectFile.corrupt
  if (result === 'FromNewerVersion') return strings.projectFile.fromNewerVersion
  if (result === 'NoSpace') return strings.projectFile.noSpace
  return strings.projectFile.importUnreadable
}

const useStyles = createStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: {
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.xl,
  },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700' },
  block: { gap: Spacing.lg },
  steps: { gap: Spacing.md },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  stepNumber: {
    color: colors.primaryForeground,
    backgroundColor: colors.tint,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderCurve: 'continuous',
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 16,
    fontWeight: '700',
    overflow: 'hidden',
  },
  stepText: { flex: 1, color: colors.foreground, fontSize: 16, lineHeight: 24 },
  editorAddress: {
    color: colors.tint,
    fontSize: 16,
    fontWeight: '700',
    paddingLeft: 40,
  },
  code: {
    color: colors.foreground,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: Spacing.lg,
    textAlign: 'center',
    fontFamily: 'monospace',
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  urlBlock: { gap: Spacing.xs },
  url: { color: colors.tint, fontSize: 16 },
  muted: { color: colors.mutedForeground, fontSize: 16 },
  notice: { color: colors.tint, fontWeight: '600' },
  status: { color: colors.foreground, fontSize: 16, fontWeight: '600' },
  hint: { gap: Spacing.sm },
  progressBlock: { gap: Spacing.sm },
  track: {
    height: 8,
    borderRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: colors.muted,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: colors.tint },
}))
