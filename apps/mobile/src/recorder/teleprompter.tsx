import { media, Spacing } from '@trimo/theme'
import { Pressable, Text } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useRecorder, useRecorderActions } from './recorder-context'
import { TOP_BAR_HEIGHT } from './recorder-top-bar'
import { ScrollingScript } from './scrolling-script'

export function Teleprompter() {
  const styles = useStyles()
  const visible = useRecorder((state) => state.settings.prompter.visible)
  const empty = useRecorder(
    (state) => state.settings.prompter.script.trim() === ''
  )
  const takes = useRecorder((state) => state.takes)
  const actions = useRecorderActions()
  const insets = useSafeAreaInsets()
  const top = { top: insets.top + TOP_BAR_HEIGHT + Spacing.sm }
  if (!visible) return null
  if (empty)
    return (
      <Pressable
        accessibilityRole='button'
        onPress={() => actions.setScriptOpen(true)}
        style={[styles.box, styles.emptyBox, top]}
      >
        <Text style={styles.empty}>{strings.recorder.emptyScript}</Text>
      </Pressable>
    )
  return (
    <Pressable
      accessibilityLabel={strings.recorder.teleprompter}
      accessibilityHint={strings.recorder.prompterHint}
      onPress={actions.togglePrompting}
      style={[styles.box, top]}
    >
      <RecorderScript key={takes} />
    </Pressable>
  )
}

function RecorderScript() {
  const prompter = useRecorder((state) => state.settings.prompter)
  const prompting = useRecorder((state) => state.prompting)
  return <ScrollingScript prompter={prompter} running={prompting} />
}

const useStyles = createStyles((colors) => ({
  box: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    height: '30%',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: media.scrim,
  },
  emptyBox: { alignItems: 'center', justifyContent: 'center' },
  empty: { color: colors.mutedForeground, fontSize: 16, textAlign: 'center' },
}))
