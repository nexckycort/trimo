import { useState } from 'react'
import { NameDialog } from '@/components/name-dialog'
import { strings } from '@/i18n/strings'
import { DeleteDialog } from '@/projects/delete-dialog'

type Request = { open: 'rename' | 'delete' | null; id: string; name: string }

export const useRowDialogs = () => {
  const [request, setRequest] = useState(NOTHING)
  return {
    request,
    close: () => setRequest((current) => ({ ...current, open: null })),
    askRename: (id: string, name: string) =>
      setRequest({ open: 'rename', id, name }),
    askDelete: (id: string) => setRequest({ open: 'delete', id, name: '' }),
  }
}

export function RowDialogs({
  request,
  words = strings.projects,
  onClose,
  onRename,
  onDelete,
}: {
  request: Request
  words?: { renameTitle: string; deleteTitle: string; deleteMessage: string }
  onClose: () => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
}) {
  const onOpenChange = (open: boolean) => {
    if (!open) onClose()
  }
  return (
    <>
      <NameDialog
        required
        label={strings.projects.nameLabel}
        open={request.open === 'rename'}
        name={request.name}
        title={words.renameTitle}
        onOpenChange={onOpenChange}
        onSave={(name) => {
          onClose()
          onRename(request.id, name)
        }}
      />
      <DeleteDialog
        open={request.open === 'delete'}
        title={words.deleteTitle}
        message={words.deleteMessage}
        onOpenChange={onOpenChange}
        onDelete={() => onDelete(request.id)}
      />
    </>
  )
}

const NOTHING: Request = { open: null, id: '', name: '' }
