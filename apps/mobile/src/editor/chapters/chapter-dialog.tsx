import {
  type Chapter,
  chapterProblem,
  chapterTimeAt,
  formatChapter,
  MAX_CHAPTER_TITLE,
  normalizeTitle,
  parseChapterTime,
  projectEndUs,
  saveChapter,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useId, useState } from 'react'
import { Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { font } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useTool, useToolState } from '../tools/tool-context'
import { commitChapters, useChapters } from './chapters-store'

const close = () => {
  if (!useChapters.getState().saving) useChapters.setState({ draft: null })
}

export function ChapterDialog({ draft }: { draft: Chapter }) {
  const chapters = useChapters((state) => state.chapters)
  const saving = useChapters((state) => state.saving)
  const styles = useStyles()
  const labels = strings.chapters
  const [title, setTitle] = useState(() => draft.title)
  const [time, setTime] = useState(() => formatChapter(draft.timeUs, 'ms'))
  const { playheadUs } = useTool()
  const endUs = useToolState((state) => projectEndUs(state.project))
  const nameId = useId()
  const timeId = useId()
  if (!chapters) return null
  const chapter = {
    id: draft.id,
    title: normalizeTitle(title),
    timeUs: parseChapterTime(time),
  }
  const issue = chapterProblem(chapters, chapter, endUs)
  const message =
    chapter.timeUs < 0
      ? labels.timeFormat
      : issue && (issue !== 'nameRequired' || draft.title)
        ? labels[issue]
        : null

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {draft.title ? labels.editTitle : labels.add}
          </DialogTitle>
          <DialogDescription>{labels.fixedTime}</DialogDescription>
        </DialogHeader>
        <View style={styles.fields}>
          <Label nativeID={nameId}>{labels.name}</Label>
          <Input
            aria-labelledby={nameId}
            accessibilityLabel={labels.name}
            value={title}
            onChangeText={setTitle}
            maxLength={MAX_CHAPTER_TITLE}
            editable={!saving}
            selectTextOnFocus
          />
          <Label nativeID={timeId}>{labels.time}</Label>
          <Input
            aria-labelledby={timeId}
            accessibilityLabel={labels.time}
            value={time}
            onChangeText={setTime}
            autoCorrect={false}
            autoCapitalize='none'
            maxLength={18}
            editable={!saving}
          />
          <Button
            variant='secondary'
            disabled={saving}
            onPress={() =>
              setTime(formatChapter(chapterTimeAt(playheadUs.get()), 'ms'))
            }
          >
            <ButtonText>{labels.playheadTime}</ButtonText>
          </Button>
          {message !== null ? (
            <Text accessibilityLiveRegion='polite' style={styles.error}>
              {message}
            </Text>
          ) : null}
        </View>
        <DialogFooter>
          <Button variant='ghost' disabled={saving} onPress={close}>
            <ButtonText>{strings.common.cancel}</ButtonText>
          </Button>
          <Button
            disabled={saving || issue !== null}
            onPress={() => commitChapters(saveChapter(chapters, chapter))}
          >
            <ButtonText>{strings.common.save}</ButtonText>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const useStyles = createStyles((colors) => ({
  fields: { gap: Spacing.sm },
  error: { ...font.label, color: colors.destructive },
}))
