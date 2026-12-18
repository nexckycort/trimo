import { useSelector } from '@tanstack/react-store'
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
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { strings } from '@/i18n/strings'
import { playheadUs } from '../playback'
import { useToolState } from '../tools/tool-hooks'
import { chaptersStore, commitChapters, updateChapters } from './chapters-store'

const labels = strings.chapters

const close = () => {
  if (!chaptersStore.state.saving) updateChapters({ draft: null })
}

export function ChapterDialog({ draft }: { draft: Chapter }) {
  const chapters = useSelector(chaptersStore, (state) => state.chapters)
  const saving = useSelector(chaptersStore, (state) => state.saving)
  const endUs = useToolState((state) => projectEndUs(state.project))
  const [title, setTitle] = useState(() => draft.title)
  const [time, setTime] = useState(() => formatChapter(draft.timeUs, 'ms'))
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
        <form
          className='grid gap-4'
          onSubmit={(event) => {
            event.preventDefault()
            if (!issue) commitChapters(saveChapter(chapters, chapter))
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {draft.title ? labels.editTitle : labels.add}
            </DialogTitle>
            <DialogDescription>{labels.fixedTime}</DialogDescription>
          </DialogHeader>
          <label className='grid gap-2 text-sm font-medium'>
            {labels.name}
            <Input
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={MAX_CHAPTER_TITLE}
              disabled={saving}
            />
          </label>
          <div className='flex items-end gap-2'>
            <label className='grid flex-1 gap-2 text-sm font-medium'>
              {labels.time}
              <Input
                className='tabular-nums'
                value={time}
                onChange={(event) => setTime(event.target.value)}
                maxLength={18}
                disabled={saving}
              />
            </label>
            <Button
              type='button'
              variant='secondary'
              disabled={saving}
              onClick={() =>
                setTime(formatChapter(chapterTimeAt(playheadUs()), 'ms'))
              }
            >
              {labels.playheadTime}
            </Button>
          </div>
          <p
            className='text-sm text-destructive empty:hidden'
            aria-live='polite'
          >
            {message}
          </p>
          <DialogFooter>
            <Button
              type='button'
              variant='ghost'
              disabled={saving}
              onClick={close}
            >
              {strings.common.cancel}
            </Button>
            <Button type='submit' disabled={saving || issue !== null}>
              {strings.common.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
