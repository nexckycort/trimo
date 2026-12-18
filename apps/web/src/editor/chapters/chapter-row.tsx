import { type Chapter, formatChapter } from '@trimo/core'
import { memo } from 'react'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import EditIcon from '~icons/material-symbols/edit'
import JumpIcon from '~icons/material-symbols/skip-next'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { pausePlayback, seekPlayback } from '../playback'
import { updateChapters } from './chapters-store'

const labels = strings.chapters

export const ChapterRow = memo(function ChapterRow({
  chapter,
  available,
  disabled,
}: {
  chapter: Chapter
  available: boolean
  disabled: boolean
}) {
  return (
    <li className='flex items-center py-2'>
      <div className='min-w-0 flex-1'>
        <p className='text-sm font-medium wrap-anywhere'>{chapter.title}</p>
        <p className='text-xs text-muted-foreground tabular-nums'>
          {formatChapter(chapter.timeUs, 'ms')}
          {!available && (
            <span className='ml-2 text-destructive'>{labels.pastEnd}</span>
          )}
        </p>
      </div>
      <Button
        variant='ghost'
        size='icon'
        aria-label={labels.jump(chapter.title)}
        disabled={disabled || !available}
        onClick={() => {
          pausePlayback()
          seekPlayback(chapter.timeUs)
        }}
      >
        <JumpIcon />
      </Button>
      <Button
        variant='ghost'
        size='icon'
        aria-label={labels.edit(chapter.title)}
        disabled={disabled}
        onClick={() => {
          pausePlayback()
          updateChapters({ draft: chapter })
        }}
      >
        <EditIcon />
      </Button>
      <Button
        variant='ghost'
        size='icon'
        aria-label={labels.remove(chapter.title)}
        disabled={disabled}
        onClick={() => {
          pausePlayback()
          updateChapters({ removing: chapter })
        }}
      >
        <DeleteIcon />
      </Button>
    </li>
  )
})
