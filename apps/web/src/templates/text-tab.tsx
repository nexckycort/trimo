import { isDecoration, styleText, type TextOverlay } from '@trimo/core'
import { useState } from 'react'
import EditIcon from '~icons/material-symbols/edit-outline'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { edit, useProject } from '@/editor/editor-store'
import { seekPlayback } from '@/editor/playback'
import { strings } from '@/i18n/strings'

export function TextTab() {
  const texts = useProject().texts.filter((text) => !isDecoration(text))
  const [editing, setEditing] = useState<TextOverlay | null>(null)

  if (texts.length === 0)
    return (
      <p className='text-center text-sm text-muted-foreground'>
        {strings.templates.noTexts}
      </p>
    )
  return (
    <>
      <ul className='flex flex-col gap-2'>
        {texts.map((text) => (
          <li key={text.id}>
            <button
              type='button'
              aria-label={`${strings.text.edit}: ${text.text}`}
              onClick={() => {
                seekPlayback(text.startUs)
                setEditing(text)
              }}
              className='flex w-full items-center gap-2 rounded-lg bg-muted px-3 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50'
            >
              <span className='flex-1 truncate'>{text.text}</span>
              <EditIcon className='text-muted-foreground' />
            </button>
          </li>
        ))}
      </ul>
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        {editing && <TextForm text={editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  )
}

function TextForm({ text, onDone }: { text: TextOverlay; onDone: () => void }) {
  return (
    <DialogContent aria-describedby={undefined}>
      <form
        className='grid gap-4'
        onSubmit={(event) => {
          event.preventDefault()
          const value = new FormData(event.currentTarget).get('text')
          const next = typeof value === 'string' ? value.trim() : ''
          if (next && next !== text.text)
            edit((project) => styleText(project, text.id, { text: next }))
          onDone()
        }}
      >
        <DialogHeader>
          <DialogTitle>{strings.text.edit}</DialogTitle>
        </DialogHeader>
        <textarea
          name='text'
          aria-label={strings.text.contentLabel}
          defaultValue={text.text}
          rows={3}
          onFocus={(event) => event.currentTarget.select()}
          className='w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm'
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button type='button' variant='outline'>
              {strings.webProjects.cancel}
            </Button>
          </DialogClose>
          <Button type='submit'>{strings.webProjects.save}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
