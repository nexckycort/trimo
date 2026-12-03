import { StyleSheet, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useEditor } from './editor-store'
import { KeyframeButton } from './keyframe-button'
import { Timecode } from './timecode'
import type { Playback } from './use-playback'

export function Transport({
  playback,
  isPlaying,
  durationUs,
}: {
  playback: Playback
  isPlaying: boolean
  durationUs: number
}) {
  const { playheadUs, toggle } = playback
  const canUndo = useEditor((state) => state.history.past.length > 0)
  const canRedo = useEditor((state) => state.history.future.length > 0)
  const undo = useEditor((state) => state.undo)
  const redo = useEditor((state) => state.redo)

  return (
    <View style={styles.transport}>
      <View style={[styles.side, styles.start]}>
        <Timecode playheadUs={playheadUs} durationUs={durationUs} />
      </View>
      <Button
        variant='ghost'
        size='icon'
        accessibilityLabel={
          isPlaying ? strings.editor.pause : strings.editor.play
        }
        onPress={toggle}
      >
        <ButtonIcon name={isPlaying ? PAUSE : PLAY} />
      </Button>
      <View style={[styles.side, styles.end]}>
        <KeyframeButton playheadUs={playheadUs} />
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={strings.editor.undo}
          disabled={!canUndo}
          onPress={undo}
        >
          <ButtonIcon name={UNDO} />
        </Button>
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={strings.editor.redo}
          disabled={!canRedo}
          onPress={redo}
        >
          <ButtonIcon name={REDO} />
        </Button>
      </View>
    </View>
  )
}

const PLAY = {
  ios: 'play.fill',
  android: 'play_arrow',
  web: 'play_arrow',
} as const
const PAUSE = { ios: 'pause.fill', android: 'pause', web: 'pause' } as const
const UNDO = {
  ios: 'arrow.uturn.backward',
  android: 'undo',
  web: 'undo',
} as const
const REDO = {
  ios: 'arrow.uturn.forward',
  android: 'redo',
  web: 'redo',
} as const

const styles = StyleSheet.create({
  transport: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
  },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  start: { paddingLeft: Spacing.sm },
  end: { justifyContent: 'flex-end' },
})
