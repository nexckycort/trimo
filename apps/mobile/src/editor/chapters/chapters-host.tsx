import { deleteChapter } from '@trimo/core'
import { useEffect } from 'react'
import { strings } from '@/i18n/strings'
import { DeleteDialog } from '@/projects/delete-dialog'
import { ChapterDialog } from './chapter-dialog'
import { commitChapters, resetChapters, useChapters } from './chapters-store'

export function ChaptersHost() {
  const draft = useChapters((state) => state.draft)
  const removing = useChapters((state) => state.removing)
  useEffect(() => resetChapters, [])

  if (draft) return <ChapterDialog key={draft.id} draft={draft} />
  if (!removing) return null
  return (
    <DeleteDialog
      open
      title={strings.chapters.deleteTitle}
      message={removing.title}
      onOpenChange={() => useChapters.setState({ removing: null })}
      onDelete={() => {
        const chapters = useChapters.getState().chapters
        if (chapters) commitChapters(deleteChapter(chapters, removing.id))
      }}
    />
  )
}
