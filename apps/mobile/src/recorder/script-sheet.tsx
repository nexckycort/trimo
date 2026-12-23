import { Spacing } from '@trimo/theme'
import { StyleSheet, View } from 'react-native'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/i18n/strings'
import { useRecorder, useRecorderActions } from './recorder-context'
import { ScriptEditor } from './script-editor'

export function ScriptSheet() {
  const open = useRecorder((state) => state.scriptOpen)
  const prompter = useRecorder((state) => state.settings.prompter)
  const actions = useRecorderActions()
  return (
    <ScriptEditor
      open={open}
      onOpenChange={actions.setScriptOpen}
      prompter={prompter}
      onChange={actions.updatePrompter}
    >
      <View style={styles.mirror}>
        <Label>{strings.recorder.mirror}</Label>
        <Switch
          checked={prompter.mirror}
          accessibilityLabel={strings.recorder.mirror}
          onCheckedChange={(mirror) => actions.updatePrompter({ mirror })}
        />
      </View>
    </ScriptEditor>
  )
}

const styles = StyleSheet.create({
  mirror: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    minHeight: 44,
  },
})
