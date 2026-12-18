import {
  MAX_SHOT_NOTES,
  MAX_SHOT_TITLE,
  projectDurationUs,
  SHOT_STATUSES,
  type Shot,
  type ShotStatus,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import { useId, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { font } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useTool, useToolState } from '../tools/tool-context'
import { parseCue } from './cue'
import { commitShots, useStoryboard } from './storyboard-store'

const labels = strings.storyboard

const close = () => useStoryboard.setState({ editing: null })

export function ShotDialog({ shot }: { shot: Shot | null }) {
  const styles = useStyles()
  const { playheadUs } = useTool()
  const durationUs = useToolState((state) => projectDurationUs(state.project))
  const [title, setTitle] = useState(shot?.title ?? '')
  const [notes, setNotes] = useState(shot?.notes ?? '')
  const [status, setStatus] = useState<ShotStatus>(shot?.status ?? 'planned')
  const [cue, setCue] = useState(
    shot?.cueUs == null ? '' : String(shot.cueUs / 1_000_000)
  )
  const [message, setMessage] = useState('')
  const titleId = useId()
  const notesId = useId()
  const statusId = useId()
  const cueId = useId()

  const save = () => {
    const cueUs = parseCue(cue)
    if (!title.trim()) return setMessage(labels.emptyTitle)
    if (cueUs === 'invalid') return setMessage(labels.cueInvalid)
    const state = useStoryboard.getState()
    if (state.board === 'loading' || state.board._tag !== 'Ok') return
    const draft = { title: title.trim(), notes: notes.trim(), status, cueUs }
    commitShots(
      shot
        ? state.board.shots.map((item) =>
            item.id === shot.id ? { id: shot.id, ...draft } : item
          )
        : [...state.board.shots, { id: randomUUID(), ...draft }]
    )
    useStoryboard.setState({
      editing: null,
      filter:
        state.filter !== 'all' && state.filter !== status
          ? 'all'
          : state.filter,
    })
  }

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{shot ? labels.edit : labels.add}</DialogTitle>
        </DialogHeader>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.fields}
          keyboardShouldPersistTaps='handled'
        >
          <Label nativeID={titleId}>{labels.fieldTitle}</Label>
          <Input
            aria-labelledby={titleId}
            accessibilityLabel={labels.fieldTitle}
            value={title}
            onChangeText={setTitle}
            maxLength={MAX_SHOT_TITLE}
            selectTextOnFocus
          />
          <Label nativeID={notesId}>{labels.fieldNotes}</Label>
          <Input
            aria-labelledby={notesId}
            accessibilityLabel={labels.fieldNotes}
            value={notes}
            onChangeText={setNotes}
            maxLength={MAX_SHOT_NOTES}
            multiline
            style={styles.notes}
          />
          <Label nativeID={statusId}>{labels.fieldStatus}</Label>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps='handled'
          >
            <ToggleGroup
              type='single'
              value={status}
              accessibilityLabel={labels.fieldStatus}
              onValueChange={(value) =>
                setStatus(
                  SHOT_STATUSES.find((item) => item === value) ?? 'planned'
                )
              }
            >
              {SHOT_STATUSES.map((item) => (
                <ToggleGroupItem
                  key={item}
                  value={item}
                  accessibilityLabel={labels.status[item]}
                >
                  <ToggleGroupItemText>
                    {labels.status[item]}
                  </ToggleGroupItemText>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </ScrollView>
          <Label nativeID={cueId}>{labels.fieldCue}</Label>
          <Input
            aria-labelledby={cueId}
            accessibilityLabel={labels.fieldCue}
            value={cue}
            onChangeText={setCue}
            keyboardType='decimal-pad'
            autoCorrect={false}
            autoCapitalize='none'
            maxLength={17}
          />
          <Text style={styles.hint}>{labels.cueHint}</Text>
          <View style={styles.row}>
            <Button
              variant='secondary'
              disabled={durationUs === 0}
              onPress={() =>
                setCue(String(Math.round(playheadUs.get()) / 1_000_000))
              }
            >
              <ButtonText>{labels.capturePlayhead}</ButtonText>
            </Button>
            {cue ? (
              <Button variant='ghost' onPress={() => setCue('')}>
                <ButtonText>{labels.unset}</ButtonText>
              </Button>
            ) : null}
          </View>
          {message ? (
            <Text accessibilityLiveRegion='polite' style={styles.error}>
              {message}
            </Text>
          ) : null}
        </ScrollView>
        <DialogFooter>
          <Button variant='ghost' onPress={close}>
            <ButtonText>{strings.common.cancel}</ButtonText>
          </Button>
          <Button testID='shot-save' onPress={save}>
            <ButtonText>{strings.common.save}</ButtonText>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const useStyles = createStyles((colors) => ({
  scroll: { flexShrink: 1 },
  fields: { gap: Spacing.sm },
  notes: { minHeight: 88, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: Spacing.sm },
  hint: { ...font.label, fontWeight: '400', color: colors.mutedForeground },
  error: { ...font.label, color: colors.destructive },
}))
