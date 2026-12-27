import { Spacing } from '@trimo/theme'
import { StyleSheet, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { canRedo, canUndo, useEditor } from '@/editor/editor-store'
import { ScrubBar } from '@/editor/fullscreen/scrub-bar'
import { Timecode } from '@/editor/timecode'
import { PlayButton } from '@/editor/transport'
import type { Playback } from '@/editor/use-playback'
import { strings } from '@/i18n/strings'
import { useColors } from '@/theme/use-theme'

export function TemplateTransport({
  playback,
  isPlaying,
  durationUs,
}: {
  playback: Playback
  isPlaying: boolean
  durationUs: number
}) {
  const colors = useColors()
  const undoable = useEditor(canUndo)
  const redoable = useEditor(canRedo)
  const undo = useEditor((state) => state.undo)
  const redo = useEditor((state) => state.redo)

  return (
    <>
      <View style={styles.scrub}>
        <ScrubBar
          testID='template-scrub'
          playback={playback}
          durationUs={durationUs}
          color={colors.foreground}
          railColor={colors.border}
        />
      </View>
      <View style={styles.transport}>
        <View style={[styles.side, styles.start]}>
          <Timecode playheadUs={playback.playheadUs} durationUs={durationUs} />
        </View>
        <PlayButton isPlaying={isPlaying} onToggle={playback.toggle} />
        <View style={[styles.side, styles.end]}>
          <Button
            variant='ghost'
            size='icon'
            accessibilityLabel={strings.editor.undo}
            disabled={!undoable}
            onPress={undo}
          >
            <ButtonIcon name={UNDO} />
          </Button>
          <Button
            variant='ghost'
            size='icon'
            accessibilityLabel={strings.editor.redo}
            disabled={!redoable}
            onPress={redo}
          >
            <ButtonIcon name={REDO} />
          </Button>
        </View>
      </View>
    </>
  )
}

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
  scrub: { paddingHorizontal: Spacing.lg },
  transport: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
  },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  start: { paddingLeft: Spacing.sm },
  end: { justifyContent: 'flex-end' },
})
