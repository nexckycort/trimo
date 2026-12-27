import { NameDialog } from '@/components/name-dialog'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { useSelectedText } from '../tools/tool-context'
import { useRestyleText } from './text-style-panel'

export function TextEditHost() {
  const text = useSelectedText()
  const editing = useEditor((state) => state.editingText)
  const setEditingText = useEditor((state) => state.setEditingText)
  const restyle = useRestyleText()
  return (
    <TextDialog
      open={editing && text !== undefined}
      text={text?.text ?? ''}
      onOpenChange={setEditingText}
      onSubmit={(value) => {
        if (text) restyle(text, { text: value })
        setEditingText(false)
      }}
    />
  )
}

export function TextDialog({
  open,
  text,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  text: string
  onOpenChange: (open: boolean) => void
  onSubmit: (text: string) => void
}) {
  return (
    <NameDialog
      open={open}
      title={strings.text.edit}
      label={strings.text.contentLabel}
      name={text}
      required
      onOpenChange={onOpenChange}
      onSave={onSubmit}
    />
  )
}
