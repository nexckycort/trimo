import {
  blockLead,
  blockMembers,
  deleteText,
  duplicateText,
  isDecoration,
  type TextOverlay,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import type { SharedValue } from 'react-native-reanimated'
import { useEditor } from '../editor-store'
import type { TextBoxActions } from './text-corners'

const currentTexts = () => useEditor.getState().history.present.texts

export const useTextActions = (
  text: TextOverlay,
  playheadUs: SharedValue<number>
): TextBoxActions => {
  const edit = useEditor((state) => state.edit)
  const selectText = useEditor((state) => state.selectText)
  const setEditingText = useEditor((state) => state.setEditingText)
  return {
    onDelete: () => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      edit((current) => deleteText(current, text.id))
      selectText(null)
    },
    onEdit: () => {
      const lead = blockLead(blockMembers(currentTexts(), text.id))
      if (isDecoration(text) && lead) selectText(lead.id)
      setEditingText(true)
    },
    onDuplicate: () => {
      const copyId = randomUUID()
      void Haptics.selectionAsync()
      edit((current) => duplicateText(current, text.id, copyId))
      selectText(copyId)
      const copy = currentTexts().find((candidate) => candidate.id === copyId)
      if (copy) playheadUs.set(copy.startUs)
    },
  }
}
