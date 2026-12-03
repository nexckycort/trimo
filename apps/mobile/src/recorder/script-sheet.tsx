import { useEffect, useState } from 'react'
import { Keyboard, Platform, StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Slider, SliderValue } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useRecorder, useRecorderActions } from './recorder-context'
import { formatFontSize, formatSpeed } from './recorder-math'

export function ScriptSheet() {
  const open = useRecorder((state) => state.scriptOpen)
  const actions = useRecorderActions()
  return (
    <Sheet open={open} onOpenChange={actions.setScriptOpen}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{strings.recorder.teleprompter}</SheetTitle>
        </SheetHeader>
        <ScriptForm />
        <KeyboardSpacer />
      </SheetContent>
    </Sheet>
  )
}

function ScriptForm() {
  const prompter = useRecorder((state) => state.settings.prompter)
  const actions = useRecorderActions()
  const speed = useSharedValue(prompter.speed)
  const fontSize = useSharedValue(prompter.fontSize)
  return (
    <View style={styles.body}>
      <Input
        multiline
        defaultValue={prompter.script}
        accessibilityLabel={strings.recorder.script}
        placeholder={strings.recorder.scriptPlaceholder}
        textAlignVertical='top'
        onEndEditing={(event) =>
          actions.updatePrompter({ script: event.nativeEvent.text })
        }
        style={styles.script}
      />
      <View style={styles.row}>
        <View style={styles.label}>
          <Label>{strings.recorder.speed}</Label>
        </View>
        <Slider
          value={prompter.speed}
          min={0.5}
          max={3}
          step={0.1}
          detent={1}
          liveValue={speed}
          accessibilityLabel={strings.recorder.speed}
          accessibilityValueText={formatSpeed(prompter.speed)}
          onValueCommit={(value) =>
            actions.updatePrompter({ speed: Math.round(value * 10) / 10 })
          }
        />
        <SliderValue value={speed} format={formatSpeed} />
      </View>
      <View style={styles.row}>
        <View style={styles.label}>
          <Label>{strings.recorder.fontSize}</Label>
        </View>
        <Slider
          value={prompter.fontSize}
          min={18}
          max={48}
          step={1}
          liveValue={fontSize}
          accessibilityLabel={strings.recorder.fontSize}
          accessibilityValueText={formatFontSize(prompter.fontSize)}
          onValueCommit={(value) =>
            actions.updatePrompter({ fontSize: Math.round(value) })
          }
        />
        <SliderValue value={fontSize} format={formatFontSize} />
      </View>
      <View style={[styles.row, styles.spread]}>
        <Label>{strings.recorder.mirror}</Label>
        <Switch
          checked={prompter.mirror}
          accessibilityLabel={strings.recorder.mirror}
          onCheckedChange={(mirror) => actions.updatePrompter({ mirror })}
        />
      </View>
    </View>
  )
}

function KeyboardSpacer() {
  const insets = useSafeAreaInsets()
  const [keyboard, setKeyboard] = useState(0)

  useEffect(() => {
    const ios = Platform.OS === 'ios'
    const show = Keyboard.addListener(
      ios ? 'keyboardWillShow' : 'keyboardDidShow',
      (event) => setKeyboard(event.endCoordinates.height)
    )
    const hide = Keyboard.addListener(
      ios ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboard(0)
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])

  return <View style={{ height: Math.max(0, keyboard - insets.bottom) }} />
}

const styles = StyleSheet.create({
  body: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  script: { height: 160 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  label: { width: 88 },
  spread: { justifyContent: 'space-between', minHeight: 44 },
})
