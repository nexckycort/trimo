import { useSelector } from '@tanstack/react-store'
import {
  chaptersText,
  chapterTimeAt,
  deleteChapter,
  insideVideo,
  MAX_CHAPTERS,
  projectEndUs,
  youtubeProblem,
} from '@trimo/core'
import { useEffect } from 'react'
import { toast } from 'sonner'
import AddIcon from '~icons/material-symbols/add'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { pausePlayback, playheadUs } from '../playback'
import { useToolState } from '../tools/tool-hooks'
import { ChapterDialog } from './chapter-dialog'
import { ChapterRow } from './chapter-row'
import {
  chaptersStore,
  commitChapters,
  openChapters,
  updateChapters,
} from './chapters-store'

const labels = strings.chapters

export function ChaptersPanel() {
  const projectId = useToolState((state) => state.project.id)
  const name = useToolState((state) => state.project.name)
  const endUs = useToolState((state) => projectEndUs(state.project))
  const state = useSelector(chaptersStore, (current) => current)
  useEffect(() => openChapters(projectId), [projectId])

  const chapters = state.chapters
  if (state.projectId !== projectId || !chapters) {
    return (
      <p className='text-sm text-muted-foreground' aria-live='polite'>
        {state.projectId === projectId && state.readFailed
          ? labels.readError
          : labels.loading}
      </p>
    )
  }

  const problem = youtubeProblem(chapters, endUs)
  const add = () => {
    pausePlayback()
    const timeUs = chapterTimeAt(playheadUs())
    updateChapters({
      draft: {
        id: crypto.randomUUID(),
        title: '',
        timeUs: insideVideo(timeUs, endUs) ? timeUs : 0,
      },
    })
  }

  const download = () => {
    const file = new Blob([chaptersText(chapters, 'ms') + '\n'], {
      type: 'text/plain;charset=utf-8',
    })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = `${name}-chapters.txt`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  const copy = () => {
    void navigator.clipboard.writeText(chaptersText(chapters, 'second')).then(
      () => toast.success(strings.webChapters.copied),
      () => toast.error(strings.webChapters.copyError)
    )
  }

  const removing = state.removing
  return (
    <div className='flex flex-col gap-3'>
      <Button
        onClick={add}
        disabled={state.saving || chapters.length >= MAX_CHAPTERS}
      >
        <AddIcon />
        {labels.add}
      </Button>
      {chapters.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{labels.empty}</p>
      ) : (
        <>
          <div className='flex flex-wrap gap-2'>
            <Button
              className='grow'
              variant='secondary'
              size='sm'
              disabled={state.saving || problem === 'outside'}
              onClick={download}
            >
              {strings.webChapters.downloadFile}
            </Button>
            <Button
              className='grow'
              variant='secondary'
              size='sm'
              disabled={state.saving || problem !== null}
              onClick={copy}
            >
              {strings.webChapters.copyYouTube}
            </Button>
          </div>
          <p className='text-sm text-muted-foreground' aria-live='polite'>
            {problem ? labels[problem] : labels.ready}
          </p>
          <ul className='divide-y'>
            {chapters.map((chapter) => (
              <ChapterRow
                key={chapter.id}
                chapter={chapter}
                available={insideVideo(chapter.timeUs, endUs)}
                disabled={state.saving}
              />
            ))}
          </ul>
        </>
      )}
      {state.draft && (
        <ChapterDialog key={state.draft.id} draft={state.draft} />
      )}
      {removing && (
        <AlertDialog
          open
          onOpenChange={() => updateChapters({ removing: null })}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{labels.deleteTitle}</AlertDialogTitle>
              <AlertDialogDescription className='wrap-anywhere'>
                {removing.title}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{strings.common.cancel}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() =>
                  commitChapters(deleteChapter(chapters, removing.id))
                }
              >
                {strings.common.delete}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
