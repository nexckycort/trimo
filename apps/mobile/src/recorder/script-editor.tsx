import { Spacing } from '@trimo/theme'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Slider, SliderValue } from '@/components/ui/slider'
import { strings } from '@/i18n/strings'
import { formatFontSize, formatSpeed } from './recorder-math'
import type { RecorderSettings } from './recorder-settings'

type Prompter = RecorderSettings['prompter']

export function ScriptEditor({
  open,
  onOpenChange,
  prompter,
  onChange,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  prompter: Prompter
  onChange: (change: Partial<Prompter>) => void
  children?: ReactNode
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{strings.recorder.teleprompter}</SheetTitle>
        </SheetHeader>
        <ScriptForm prompter={prompter} onChange={onChange}>
          {children}
        </ScriptForm>
      </SheetContent>
    </Sheet>
  )
}

function ScriptForm({
  prompter,
  onChange,
  children,
}: {
  prompter: Prompter
  onChange: (change: Partial<Prompter>) => void
  children?: ReactNode
}) {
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
        onEndEditing={(event) => onChange({ script: event.nativeEvent.text })}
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
            onChange({ speed: Math.round(value * 10) / 10 })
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
          onValueCommit={(value) => onChange({ fontSize: Math.round(value) })}
        />
        <SliderValue value={fontSize} format={formatFontSize} />
      </View>
      {children}
    </View>
  )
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
})
