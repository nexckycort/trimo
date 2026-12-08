import { Spacing } from '@trimo/theme'
import { StyleSheet, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { canRedo, canUndo, useEditor } from './editor-store'
import { FullscreenButton } from './fullscreen/fullscreen-button'
import { KeyframeButton } from './keyframe-button'
import { describeChange } from './session/describe-change'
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
  const undoable = useEditor(canUndo)
  const redoable = useEditor(canRedo)

  return (
    <View style={styles.transport}>
      <View style={[styles.side, styles.start]}>
        <View style={styles.timecode}>
          <Timecode playheadUs={playheadUs} durationUs={durationUs} />
        </View>
        <FullscreenButton />
      </View>
      <PlayButton isPlaying={isPlaying} onToggle={toggle} />
      <View style={[styles.side, styles.end]}>
        <KeyframeButton playheadUs={playheadUs} />
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={strings.editor.undo}
          disabled={!undoable}
          onPress={undoWithNotice}
        >
          <ButtonIcon name={UNDO} />
        </Button>
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={strings.editor.redo}
          disabled={!redoable}
          onPress={redoWithNotice}
        >
          <ButtonIcon name={REDO} />
        </Button>
      </View>
    </View>
  )
}

export function PlayButton({
  isPlaying,
  onToggle,
}: {
  isPlaying: boolean
  onToggle: () => void
}) {
  return (
    <Button
      variant='ghost'
      size='icon'
      accessibilityLabel={
        isPlaying ? strings.editor.pause : strings.editor.play
      }
      onPress={onToggle}
    >
      <ButtonIcon name={isPlaying ? PAUSE : PLAY} />
    </Button>
  )
}

const undoWithNotice = () => {
  const done = useEditor.getState().history.present
  useEditor.getState().undo()
  const restored = useEditor.getState().history.present
  if (restored === done) return
  toast(
    strings.editor.undone(
      strings.editor.changes[describeChange(restored, done)]
    )
  )
}

const redoWithNotice = () => {
  const before = useEditor.getState().history.present
  useEditor.getState().redo()
  const after = useEditor.getState().history.present
  if (after === before) return
  toast(
    strings.editor.redone(strings.editor.changes[describeChange(before, after)])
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
  timecode: { flex: 1 },
  end: { justifyContent: 'flex-end' },
})
