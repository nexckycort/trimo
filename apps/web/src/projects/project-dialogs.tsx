import { createContext, type ReactNode, use, useState } from 'react'
import { toast } from 'sonner'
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
import { deleteProject, renameProject } from './project-storage'
import type { IndexEntry } from './projects-index'

type Asking = { action: 'rename' | 'delete'; project: IndexEntry } | null

const ProjectDialogsContext = createContext<(asking: Asking) => void>(() => {})

export const useProjectDialogs = () => {
  const setAsking = use(ProjectDialogsContext)
  return {
    ask: (action: 'rename' | 'delete', project: IndexEntry) =>
      setAsking({ action, project }),
  }
}

export function ProjectDialogsProvider({ children }: { children: ReactNode }) {
  const [asking, setAsking] = useState<Asking>(null)
  const close = () => setAsking(null)
  return (
    <ProjectDialogsContext value={setAsking}>
      {children}
      <Dialog
        open={asking?.action === 'rename'}
        onOpenChange={(open) => !open && close()}
      >
        {asking?.action === 'rename' && (
          <RenameForm project={asking.project} onDone={close} />
        )}
      </Dialog>
      <AlertDialog
        open={asking?.action === 'delete'}
        onOpenChange={(open) => !open && close()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{strings.projects.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {strings.webProjects.deleteBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.webProjects.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (asking) void settle(deleteProject(asking.project.id))
              }}
            >
              {strings.webProjects.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ProjectDialogsContext>
  )
}

function RenameForm({
  project,
  onDone,
}: {
  project: IndexEntry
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
          if (name && name !== project.name)
            void settle(renameProject(project.id, name))
          onDone()
        }}
      >
        <DialogHeader>
          <DialogTitle>{strings.projects.renameTitle}</DialogTitle>
        </DialogHeader>
        <Input
          name='name'
          aria-label={strings.projects.nameLabel}
          defaultValue={project.name}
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

const REFUSALS = {
  Missing: strings.webProjects.projectMissing,
  Corrupt: strings.webProjects.projectCorrupt,
  FromNewerVersion: strings.webProjects.projectFromNewerVersion,
  OpenElsewhere: strings.webProjects.openElsewhere,
}

const settle = (change: Promise<keyof typeof REFUSALS | 'Ok'>) =>
  change
    .then((result) => {
      if (result !== 'Ok') toast.error(REFUSALS[result])
    })
    .catch(() => toast.error(strings.webProjects.saveFailed))
