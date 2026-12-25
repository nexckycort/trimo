import { blockMembers } from '@trimo/core'
import { useShallow } from 'zustand/react/shallow'
import { useEditor } from '../editor-store'

export const useBlockMembers = (textId: string | null) =>
  useEditor(
    useShallow((state) => blockMembers(state.history.present.texts, textId))
  )
