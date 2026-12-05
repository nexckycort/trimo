import { addMarkers, clearMarkers } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { Text, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { font, radius } from '@/components/ui/tokens'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useTool, useToolState } from '../tools/tool-context'
import { getToolState } from '../tools/tool-store'
import {
  audioClipToAnalyze,
  beatProgress,
  detectBeats,
  useBeatDetection,
} from './beat-detection'

export function BeatsPanel() {
  const styles = useStyles()
  const { edit, playheadUs } = useTool()
  const hasAudio = useToolState((state) => state.project.audioClips.length > 0)
  const hasMarkers = useToolState((state) => state.project.markers.length > 0)
  const status = useBeatDetection((state) => state.status)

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
          disabled={!hasAudio || status === 'analyzing'}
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
      <BeatsStatus status={status} hasAudio={hasAudio} />
    </View>
  )
}

function BeatsStatus({
  status,
  hasAudio,
}: {
  status: ReturnType<typeof useBeatDetection.getState>['status']
  hasAudio: boolean
}) {
  const styles = useStyles()
  if (status === 'analyzing') return <BeatProgress />
  if (status === 'failed')
    return <Text style={styles.message}>{strings.beats.failed}</Text>
  if (!hasAudio)
    return <Text style={styles.message}>{strings.beats.noAudio}</Text>
  return null
}

function BeatProgress() {
  const styles = useStyles()
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: beatProgress.get() }],
  }))
  return (
    <View
      style={styles.progress}
      accessibilityRole='progressbar'
      accessibilityLabel={strings.beats.analyzing}
    >
      <Text style={styles.message}>{strings.beats.analyzing}</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fill]} />
      </View>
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
  track: {
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
    backgroundColor: colors.primary,
    transformOrigin: 'left',
  },
}))
