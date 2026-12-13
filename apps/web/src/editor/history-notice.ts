import { describeChange } from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { editorStore, redoEdit, undoEdit } from './editor-store'

export const undoWithNotice = () => {
  const done = editorStore.state.history.present
  undoEdit()
  const restored = editorStore.state.history.present
  if (restored === done) return
  toast(
    strings.editor.undone(
      strings.editor.changes[describeChange(restored, done)]
    )
  )
}

export const redoWithNotice = () => {
  const before = editorStore.state.history.present
  redoEdit()
  const after = editorStore.state.history.present
  if (after === before) return
  toast(
    strings.editor.redone(strings.editor.changes[describeChange(before, after)])
  )
}
