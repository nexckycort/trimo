import { addMarkers, audioClipToAnalyze, clearMarkers } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { useAnimatedReaction } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { font } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { ProgressTrack } from '../progress-track'
import { useTool, useToolState } from '../tools/tool-context'
import { getToolState } from '../tools/tool-store'
import { beatProgress, detectBeats, useBeatDetection } from './beat-detection'
import { beatStatus, beatTargetEdges, edgesPassed } from './beat-status'

export function BeatsPanel() {
  const styles = useStyles()
  const { edit, playheadUs } = useTool()
  const hasAudio = useToolState((state) => state.project.audioClips.length > 0)
  const hasMarkers = useToolState((state) => state.project.markers.length > 0)
  const analyzing = useBeatDetection((state) => state.analyzing)
  const edges = useToolState((state) => beatTargetEdges(state.project))

  return (
    <View style={styles.body}>
      <View style={styles.actions}>
        <Button
          style={styles.action}
          onPress={() => {
            void Haptics.selectionAsync()
            const timeUs = playheadUs.get()
            edit((current) =>
              addMarkers(current, [{ id: randomUUID(), timeUs }])
            )
          }}
        >
          <ButtonIcon name={MARK} />
          <ButtonText>{strings.beats.mark}</ButtonText>
        </Button>
        <Button
          variant='secondary'
          style={styles.action}
          disabled={!hasAudio || analyzing}
          onPress={() => {
            const project = getToolState().project
            const clip = audioClipToAnalyze(project, playheadUs.get())
            if (clip) void detectBeats(project, clip, edit)
          }}
        >
          <ButtonIcon name={DETECT} />
          <ButtonText>{strings.beats.detect}</ButtonText>
        </Button>
        <Button
          variant='ghost'
          disabled={!hasMarkers}
          onPress={() => edit(clearMarkers)}
        >
          <ButtonText>{strings.beats.clear}</ButtonText>
        </Button>
      </View>
      <BeatsStatus key={edges.join()} edges={edges} hasAudio={hasAudio} />
    </View>
  )
}

function BeatsStatus({
  edges,
  hasAudio,
}: {
  edges: readonly number[]
  hasAudio: boolean
}) {
  const styles = useStyles()
  const { playheadUs } = useTool()
  const detection = useBeatDetection()
  const [targetUs, setTargetUs] = useState<number | null>(null)
  const status = useToolState((state) =>
    beatStatus(detection, state.project, targetUs)
  )

  useAnimatedReaction(
    () => edgesPassed(edges, playheadUs.get()),
    (passed, previous) => {
      if (passed !== previous) scheduleOnRN(setTargetUs, playheadUs.get())
    },
    [edges]
  )

  if (status === 'analyzing') return <BeatProgress />
  if (status === 'failed')
    return <Text style={styles.message}>{strings.beats.failed}</Text>
  if (!hasAudio)
    return <Text style={styles.message}>{strings.beats.noAudio}</Text>
  return null
}

function BeatProgress() {
  const styles = useStyles()

  return (
    <View style={styles.progress}>
      <Text style={styles.message}>{strings.beats.analyzing}</Text>
      <ProgressTrack value={beatProgress} label={strings.beats.analyzing} />
    </View>
  )
}

const MARK = {
  ios: 'mappin.and.ellipse',
  android: 'add_location',
  web: 'add_location',
} as const

const DETECT = {
  ios: 'metronome',
  android: 'graphic_eq',
  web: 'graphic_eq',
} as const

const useStyles = createStyles((colors) => ({
  body: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  action: { flex: 1 },
  message: { ...font.label, color: colors.mutedForeground },
  progress: { gap: Spacing.xs },
}))
