import { useEffect } from 'react'
import { ScrollView, View } from 'react-native'
import { useAnimatedReaction, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Button, ButtonText } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { space } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { PanelMessage, usePanelStyles } from '../rough-cut/panel'
import { useStabilization } from '../stabilize/stabilize-store'
import { useTool, useToolState } from '../tools/tool-context'
import { getToolState } from '../tools/tool-store'
import { mixTimeline, projectMixKey } from './mix-measure'
import { MixResult } from './mix-result'
import { analyzeMix, cancelMix, useMix } from './mix-store'
import { useVoiceStatus } from './use-voice-activity'

const copy = strings.audioMix

export function AudioMixPanel() {
  const panel = usePanelStyles()
  const styles = useStyles()
  const tool = useTool()
  const key = useToolState((state) => projectMixKey(state.project))
  const check = useMix((state) => state.check)
  const voiceStatus = useVoiceStatus()
  const progress = useSharedValue(0)

  const readingKey = check?.phase === 'reading' ? check.key : undefined
  useEffect(() => {
    if (readingKey !== undefined && readingKey !== key) void cancelMix()
  }, [key, readingKey])
  useEffect(
    () => () => {
      void cancelMix()
    },
    []
  )

  useAnimatedReaction(
    () => tool.playing.get(),
    (playing, previous) => {
      if (playing && !previous) scheduleOnRN(cancelMix, 'playback')
    }
  )

  const current = check?.key === key ? check : undefined
  const reading = current?.phase === 'reading'
  const stale = check?.phase === 'ready' && check.key !== key

  return (
    <ScrollView contentContainerStyle={panel.body}>
      <PanelMessage>{copy.intro}</PanelMessage>
      {voiceStatus === 'listening' ? (
        <PanelMessage>{copy.pendingVoice}</PanelMessage>
      ) : null}
      {voiceStatus === 'failed' ? (
        <PanelMessage>{copy.missingVoice}</PanelMessage>
      ) : null}
      <View style={styles.actions}>
        <Button
          disabled={reading || voiceStatus === 'listening'}
          onPress={async () => {
            await tool.pause()
            const project = getToolState().project
            analyzeMix(
              projectMixKey(project),
              mixTimeline(project, useStabilization.getState().uris),
              progress
            )
          }}
        >
          <ButtonText>
            {current?.phase === 'ready' ? copy.recheck : copy.check}
          </ButtonText>
        </Button>
        {reading ? (
          <Button variant='secondary' onPress={() => void cancelMix()}>
            <ButtonText>{strings.common.cancel}</ButtonText>
          </Button>
        ) : null}
      </View>
      {reading ? <Progress value={progress} label={copy.progress} /> : null}
      {stale ? <PanelMessage>{copy.stale}</PanelMessage> : null}
      {current?.phase === 'failed' ? (
        <PanelMessage>{current.message}</PanelMessage>
      ) : null}
      {current?.phase === 'ready' ? <MixResult mix={current.mix} /> : null}
    </ScrollView>
  )
}

const useStyles = createStyles(() => ({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
}))
