import { createContext, type ReactNode, use, useState } from 'react'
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { strings } from '@/i18n/strings'
import {
  deleteTemplateEntry,
  renameTemplateEntry,
  type TemplateEntry,
} from './templates-store'

type Asking = { action: 'rename' | 'delete'; template: TemplateEntry } | null

const TemplateDialogsContext = createContext<(asking: Asking) => void>(() => {})

export const useTemplateDialogs = () => {
  const setAsking = use(TemplateDialogsContext)
  return {
    ask: (action: 'rename' | 'delete', template: TemplateEntry) =>
      setAsking({ action, template }),
  }
}

export function TemplateDialogsProvider({ children }: { children: ReactNode }) {
  const [asking, setAsking] = useState<Asking>(null)
  const close = () => setAsking(null)
  return (
    <TemplateDialogsContext value={setAsking}>
      {children}
      <Dialog
        open={asking?.action === 'rename'}
        onOpenChange={(open) => !open && close()}
      >
        {asking?.action === 'rename' && (
          <RenameForm template={asking.template} onDone={close} />
        )}
      </Dialog>
      <AlertDialog
        open={asking?.action === 'delete'}
        onOpenChange={(open) => !open && close()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{strings.templates.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {strings.templates.deleteMessage}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.webProjects.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (asking) deleteTemplateEntry(asking.template.id)
              }}
            >
              {strings.webProjects.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TemplateDialogsContext>
  )
}

function RenameForm({
  template,
  onDone,
}: {
  template: TemplateEntry
  onDone: () => void
}) {
  return (
    <DialogContent aria-describedby={undefined}>
      <form
        className='grid gap-4'
        onSubmit={(event) => {
          event.preventDefault()
          const value = new FormData(event.currentTarget).get('name')
          const name = typeof value === 'string' ? value.trim() : ''
          if (name && name !== template.name)
            renameTemplateEntry(template.id, name)
          onDone()
        }}
      >
        <DialogHeader>
          <DialogTitle>{strings.templates.renameTitle}</DialogTitle>
        </DialogHeader>
        <Input
          name='name'
          aria-label={strings.projects.nameLabel}
          defaultValue={template.name}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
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
