import { createContext, type ReactNode, use, useState } from 'react'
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
          <NameForm
            title={strings.templates.renameTitle}
            label={strings.projects.nameLabel}
            name={asking.template.name}
            onSave={(name) => {
              if (name && name !== asking.template.name)
                void renameTemplateEntry(asking.template.id, name)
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
            <AlertDialogTitle>{strings.templates.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {strings.templates.deleteMessage}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.webProjects.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (asking) void deleteTemplateEntry(asking.template.id)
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
