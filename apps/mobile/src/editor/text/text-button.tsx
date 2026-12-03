import { addText } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import type { SharedValue } from 'react-native-reanimated'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { ToolbarButton } from '../editor-toolbar'

export function TextButton({
  playheadUs,
  disabled,
}: {
  playheadUs: SharedValue<number>
  disabled: boolean
}) {
  const edit = useEditor((state) => state.edit)
  const selectText = useEditor((state) => state.selectText)
  const setEditingText = useEditor((state) => state.setEditingText)

  const add = () => {
    const textId = randomUUID()
    edit((current) =>
      addText(current, textId, playheadUs.get(), strings.text.placeholder)
    )
    selectText(textId)
    setEditingText(true)
  }

  return (
    <ToolbarButton
      label={strings.text.add}
      symbol={{ ios: 'textformat', android: 'title', web: 'title' }}
      disabled={disabled}
      onPress={add}
    />
  )
}
