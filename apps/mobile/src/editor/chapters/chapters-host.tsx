import { deleteChapter } from '@trimo/core'
import { useEffect } from 'react'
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
import { ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { ChapterDialog } from './chapter-dialog'
import { commitChapters, resetChapters, useChapters } from './chapters-store'

export function ChaptersHost() {
  const draft = useChapters((state) => state.draft)
  const removing = useChapters((state) => state.removing)
  useEffect(() => resetChapters, [])

  if (draft) return <ChapterDialog key={draft.id} draft={draft} />
  if (!removing) return null
  return (
    <AlertDialog
      open
      onOpenChange={() => useChapters.setState({ removing: null })}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{strings.chapters.deleteTitle}</AlertDialogTitle>
          <AlertDialogDescription>{removing.title}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <ButtonText>{strings.common.cancel}</ButtonText>
          </AlertDialogCancel>
          <AlertDialogAction
            variant='destructive'
            onPress={() => {
              const chapters = useChapters.getState().chapters
              if (chapters) commitChapters(deleteChapter(chapters, removing.id))
            }}
          >
            <ButtonText>{strings.common.delete}</ButtonText>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
