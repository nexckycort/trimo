import {
  captionReplacements,
  captionShiftRangeUs,
  formatCueTime,
  formatTimecode,
  replaceCaptionText,
  shiftCaptions,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { useDeferredValue, useMemo, useState } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useTool, useToolState } from '../tools/tool-context'
import { formatOffsetMs, shiftPreview } from './caption-offset'

const copy = strings.captions.batch

type Mode = 'replace' | 'sync' | null

export function CaptionBatch() {
  const styles = useStyles()
  const [mode, setMode] = useState<Mode>(null)
  const toggle = (next: 'replace' | 'sync') =>
    setMode(mode === next ? null : next)
  return (
    <View accessibilityLabel={copy.tools} style={styles.batch}>
      <View style={styles.modes}>
        <Button
          size='sm'
          variant={mode === 'replace' ? 'secondary' : 'outline'}
          testID='caption-batch-replace'
          accessibilityState={{ expanded: mode === 'replace' }}
          onPress={() => toggle('replace')}
        >
          <ButtonText>{copy.replace}</ButtonText>
        </Button>
        <Button
          size='sm'
          variant={mode === 'sync' ? 'secondary' : 'outline'}
          testID='caption-batch-sync'
          accessibilityState={{ expanded: mode === 'sync' }}
          onPress={() => toggle('sync')}
        >
          <ButtonText>{copy.sync}</ButtonText>
        </Button>
      </View>
      {mode === 'replace' ? <ReplaceForm /> : null}
      {mode === 'sync' ? <ShiftForm /> : null}
    </View>
  )
}

function ReplaceForm() {
  const styles = useStyles()
  const { edit, seek } = useTool()
  const project = useToolState((state) => state.project)
  const [find, setFind] = useState('')
  const [replacement, setReplacement] = useState('')
  const [wholeWord, setWholeWord] = useState(true)
  const [matchCase, setMatchCase] = useState(false)
  const search = useDeferredValue(
    useMemo(
      () => ({ find, replacement, wholeWord, matchCase }),
      [find, replacement, wholeWord, matchCase]
    )
  )
  const preview = useMemo(
    () => captionReplacements(project, search),
    [project, search]
  )
  return (
    <View style={styles.form}>
      <View style={styles.field}>
        <Label>{copy.find}</Label>
        <Input
          value={find}
          onChangeText={setFind}
          maxLength={200}
          autoCapitalize='none'
          autoCorrect={false}
          accessibilityLabel={copy.find}
          testID='caption-batch-find'
        />
      </View>
      <View style={styles.field}>
        <Label>{copy.replacement}</Label>
        <Input
          value={replacement}
          onChangeText={setReplacement}
          maxLength={200}
          autoCapitalize='none'
          autoCorrect={false}
          accessibilityLabel={copy.replacement}
          testID='caption-batch-replacement'
        />
      </View>
      <SwitchRow
        label={copy.wholeWord}
        checked={wholeWord}
        onChange={setWholeWord}
      />
      <SwitchRow
        label={copy.matchCase}
        checked={matchCase}
        onChange={setMatchCase}
      />
      <Text
        accessibilityLiveRegion='polite'
        style={styles.status}
        maxFontSizeMultiplier={1.5}
      >
        {search.find !== ''
          ? copy.replaceCount(preview.changes.length)
          : copy.replaceHelp}
        {preview.skipped > 0 ? ` ${copy.skipCount(preview.skipped)}` : null}
      </Text>
      {preview.changes.slice(0, 3).map((change) => {
        const time = formatTimecode(change.startUs)
        return (
          <View key={change.id} style={styles.change}>
            <Pressable
              accessibilityRole='button'
              accessibilityLabel={strings.captions.lineAt(time)}
              hitSlop={8}
              onPress={() => seek(change.startUs)}
            >
              <Text style={styles.time} maxFontSizeMultiplier={1.3}>
                {time}
              </Text>
            </Pressable>
            <Text
              numberOfLines={1}
              style={styles.before}
              maxFontSizeMultiplier={1.5}
            >
              {change.before}
            </Text>
            <Text
              numberOfLines={1}
              style={styles.after}
              maxFontSizeMultiplier={1.5}
            >
              {change.after}
            </Text>
          </View>
        )
      })}
      <Button
        size='sm'
        testID='caption-batch-apply'
        disabled={preview.changes.length === 0}
        onPress={() => {
          edit((current) => replaceCaptionText(current, search))
          setFind('')
          void Haptics.selectionAsync()
        }}
      >
        <ButtonText>{copy.applyReplacement}</ButtonText>
      </Button>
    </View>
  )
}

function ShiftForm() {
  const styles = useStyles()
  const { edit } = useTool()
  const project = useToolState((state) => state.project)
  const [milliseconds, setMilliseconds] = useState('')
  const range = useMemo(() => captionShiftRangeUs(project), [project])
  if (!range) return null
  const { offsetUs, appliedUs } = shiftPreview(range, milliseconds)
  const firstUs = -range.minUs
  return (
    <View style={styles.form}>
      <View style={styles.field}>
        <Label>{copy.offset}</Label>
        <Input
          value={milliseconds}
          onChangeText={setMilliseconds}
          keyboardType={
            Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'
          }
          placeholder='-250'
          autoCorrect={false}
          accessibilityLabel={copy.offset}
          testID='caption-shift-offset'
        />
      </View>
      <Text style={styles.status} maxFontSizeMultiplier={1.5}>
        {copy.offsetHelp}
      </Text>
      {offsetUs ? (
        <Text
          accessibilityLiveRegion='polite'
          style={styles.status}
          maxFontSizeMultiplier={1.5}
        >
          {appliedUs === 0
            ? offsetUs < 0
              ? copy.atStart
              : copy.atEnd
            : `${offsetUs !== appliedUs ? `${copy.limited(formatOffsetMs(appliedUs))} ` : ''}${copy.firstCue(
                formatCueTime(firstUs),
                formatCueTime(firstUs + appliedUs)
              )}`}
        </Text>
      ) : null}
      <Button
        size='sm'
        testID='caption-shift-apply'
        disabled={appliedUs === 0}
        onPress={() => {
          if (offsetUs === null) return
          edit((current) => shiftCaptions(current, offsetUs))
          setMilliseconds('')
          void Haptics.selectionAsync()
        }}
      >
        <ButtonText>{copy.applyShift}</ButtonText>
      </Button>
    </View>
  )
}

function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const styles = useStyles()
  return (
    <View style={styles.switchRow}>
      <Text style={styles.switchLabel} maxFontSizeMultiplier={1.5}>
        {label}
      </Text>
      <Switch
        checked={checked}
        accessibilityLabel={label}
        onCheckedChange={onChange}
      />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  batch: { gap: Spacing.sm, paddingBottom: Spacing.sm },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  form: {
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
  },
  field: { gap: Spacing.xs },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchLabel: { flex: 1, color: colors.foreground, fontSize: 15 },
  status: { color: colors.mutedForeground, fontSize: 13 },
  change: { gap: 2 },
  time: {
    color: colors.mutedForeground,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    textDecorationLine: 'underline',
  },
  before: {
    color: colors.mutedForeground,
    fontSize: 13,
    textDecorationLine: 'line-through',
  },
  after: { color: colors.foreground, fontSize: 13 },
}))
