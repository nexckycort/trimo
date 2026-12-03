import { addOverlay } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import type { SharedValue } from 'react-native-reanimated'
import { strings } from '@/i18n/strings'
import { pickOneMedia } from '@/lib/media-import'
import { useEditor } from '../editor-store'
import { ToolbarButton } from '../editor-toolbar'

export function OverlayButton({
  playheadUs,
  disabled,
}: {
  playheadUs: SharedValue<number>
  disabled: boolean
}) {
  const edit = useEditor((state) => state.edit)
  const selectOverlay = useEditor((state) => state.selectOverlay)

  const importOverlay = async () => {
    const asset = await pickOneMedia()
    if (!asset) return
    const overlayId = randomUUID()
    edit((current) => addOverlay(current, asset, overlayId, playheadUs.get()))
    selectOverlay(overlayId)
  }

  return (
    <ToolbarButton
      label={strings.overlay.add}
      symbol={{
        ios: 'square.on.square',
        android: 'picture_in_picture',
        web: 'picture_in_picture',
      }}
      disabled={disabled}
      onPress={importOverlay}
    />
  )
}
