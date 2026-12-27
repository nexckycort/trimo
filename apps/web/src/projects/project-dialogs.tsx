import { createContext, type ReactNode, use, useState } from 'react'
import { toast } from 'sonner'
import { NameForm } from '@/components/name-form'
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
import { Dialog } from '@/components/ui/dialog'
import { strings } from '@/i18n/strings'
import { deleteProject, renameProject } from './project-storage'
import type { IndexEntry } from './projects-index'

type Asking = { action: 'rename' | 'delete'; project: IndexEntry } | null

const ProjectDialogsContext = createContext<(asking: Asking) => void>(() => {})

export const useProjectDialogs = () => {
  const setAsking = use(ProjectDialogsContext)
  return {
    settle: settleProjectChange,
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
          <NameForm
            title={strings.projects.renameTitle}
            label={strings.projects.nameLabel}
            name={asking.project.name}
            onSave={(name) => {
              if (name && name !== asking.project.name)
                void settleProjectChange(renameProject(asking.project.id, name))
              close()
            }}
          />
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
                if (asking)
                  void settleProjectChange(deleteProject(asking.project.id))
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

const REFUSALS = {
  Missing: strings.webProjects.projectMissing,
  Corrupt: strings.webProjects.projectCorrupt,
  FromNewerVersion: strings.webProjects.projectFromNewerVersion,
  OpenElsewhere: strings.webProjects.openElsewhere,
}

const settleProjectChange = (change: Promise<keyof typeof REFUSALS | 'Ok'>) =>
  change
    .then((result) => {
      if (result !== 'Ok') toast.error(REFUSALS[result])
    })
    .catch(() => toast.error(strings.webProjects.saveFailed))
