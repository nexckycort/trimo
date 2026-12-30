import { media, Spacing } from '@trimo/theme'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { radius } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { ScriptEditor } from '@/recorder/script-editor'
import { ScrollingScript } from '@/recorder/scrolling-script'
import { useToolStore } from '../tools/tool-store'
import { setScriptOpen, updatePrompter, useVoiceOver } from './voice-over-store'

export function VoiceOverPrompter() {
  const open = useToolStore((state) => state.voiceOverOpen)
  const visible = useVoiceOver((state) => state.settings.prompter.visible)
  const phase = useVoiceOver((state) => state.phase)
  if (!open || !visible) return null
  if (phase === 'recording') return <RecordingScript />
  if (phase === 'ready') return <EditableScript />
  if (phase === 'countdown') return <WaitingScript />
  return null
}

function RecordingScript() {
  const [held, setHeld] = useState(false)
  const prompter = usePrompter()
  if (prompter.script.trim() === '') return null
  return (
    <Pressable
      testID='voice-over-prompter'
      accessibilityLabel={strings.recorder.teleprompter}
      accessibilityHint={strings.recorder.prompterHint}
      onPress={() => setHeld((current) => !current)}
      style={styles.box}
    >
      <ScrollingScript prompter={prompter} running={!held} />
    </Pressable>
  )
}

function EditableScript() {
  const prompter = usePrompter()
  const empty = prompter.script.trim() === ''
  return (
    <Pressable
      testID='voice-over-prompter'
      accessibilityRole='button'
      accessibilityLabel={
        empty ? strings.recorder.emptyScript : strings.recorder.script
      }
      onPress={() => setScriptOpen(true)}
      style={[styles.box, empty ? styles.empty : null]}
    >
      {empty ? (
        <Text style={styles.hint}>{strings.recorder.emptyScript}</Text>
      ) : (
        <ScrollingScript prompter={prompter} running={false} />
      )}
    </Pressable>
  )
}

function WaitingScript() {
  const prompter = usePrompter()
  if (prompter.script.trim() === '') return null
  return (
    <View
      accessible
      testID='voice-over-prompter'
      accessibilityLabel={strings.recorder.teleprompter}
      style={styles.box}
    >
      <ScrollingScript prompter={prompter} running={false} />
    </View>
  )
}

export function VoiceOverScriptEditor() {
  const open = useVoiceOver((state) => state.scriptOpen)
  const prompter = useVoiceOver((state) => state.settings.prompter)
  return (
    <ScriptEditor
      open={open}
      onOpenChange={setScriptOpen}
      prompter={prompter}
      onChange={updatePrompter}
    />
  )
}

const usePrompter = () => ({
  ...useVoiceOver((state) => state.settings.prompter),
  mirror: false,
})

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    right: Spacing.sm,
    height: '40%',
    minHeight: 96,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: media.softScrim,
  },
  empty: { alignItems: 'center', justifyContent: 'center' },
  hint: { color: media.foreground, fontSize: 16, textAlign: 'center' },
})
