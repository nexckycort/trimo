import { addAudioClip, deleteAudioClip, projectDurationUs } from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { strings } from '@/i18n/strings'
import { pickAudio } from '@/lib/media-import'
import type { Tool } from '../tools/types'
import { AudioVolumePanel, ClipVolumePanel } from './volume-panels'

export const audioTools: Tool[] = [
  {
    id: 'audio',
    label: strings.audio.add,
    symbol: { ios: 'music.note', android: 'music_note', web: 'music_note' },
    scope: 'root',
    order: 200,
    menu: 'menu:audio',
  },
  {
    id: 'audio.music',
    label: strings.audio.music,
    symbol: {
      ios: 'music.note.list',
      android: 'library_music',
      web: 'library_music',
    },
    scope: 'menu:audio',
    order: 100,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    onPress: async (context) => {
      const asset = await pickAudio()
      if (!asset) return
      const clipId = randomUUID()
      context.edit((current) =>
        addAudioClip(current, asset, clipId, context.playheadUs.get())
      )
      context.select({ scope: 'audio', id: clipId })
    },
  },
  {
    id: 'clip.volume',
    label: strings.audio.volume,
    symbol: {
      ios: 'speaker.wave.2',
      android: 'volume_up',
      web: 'volume_up',
    },
    scope: 'clip',
    order: 300,
    isEnabled: (state) => {
      const clip = state.project.clips.find(
        (candidate) => candidate.id === state.selection?.id
      )
      return (
        clip !== undefined &&
        state.project.assets[clip.assetId]?.kind === 'video'
      )
    },
    panel: ClipVolumePanel,
  },
  {
    id: 'audio.volume',
    label: strings.audio.volume,
    symbol: {
      ios: 'speaker.wave.2',
      android: 'volume_up',
      web: 'volume_up',
    },
    scope: 'audio',
    order: 100,
    panel: AudioVolumePanel,
  },
  {
    id: 'audio.delete',
    label: strings.common.delete,
    symbol: { ios: 'trash', android: 'delete', web: 'delete' },
    scope: 'audio',
    order: 1000,
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.edit((current) => deleteAudioClip(current, id))
      context.select(null)
    },
  },
]
