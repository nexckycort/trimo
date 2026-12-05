import type { SharedValue } from 'react-native-reanimated'
import { useEditor } from '../editor-store'

export const revealAddedText = (
  textId: string,
  playheadUs: SharedValue<number>
) => {
  const added = useEditor
    .getState()
    .history.present.texts.find((text) => text.id === textId)
  if (added && playheadUs.get() >= added.endUs) playheadUs.set(added.startUs)
}
