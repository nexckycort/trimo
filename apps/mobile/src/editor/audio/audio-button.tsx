import { addAudioClip } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import type { SharedValue } from 'react-native-reanimated'
import { strings } from '@/i18n/strings'
import { pickAudio } from '@/lib/media-import'
import { useEditor } from '../editor-store'
import { ToolbarButton } from '../editor-toolbar'

export function AudioButton({
  playheadUs,
  disabled,
}: {
  playheadUs: SharedValue<number>
  disabled: boolean
}) {
  const edit = useEditor((state) => state.edit)
  const selectAudio = useEditor((state) => state.selectAudio)

  const importAudio = async () => {
    const asset = await pickAudio()
    if (!asset) return
    const clipId = randomUUID()
    edit((current) => addAudioClip(current, asset, clipId, playheadUs.get()))
    selectAudio(clipId)
  }

  return (
    <ToolbarButton
      label={strings.audio.add}
      symbol={{ ios: 'music.note', android: 'music_note', web: 'music_note' }}
      disabled={disabled}
      onPress={importAudio}
    />
  )
}
