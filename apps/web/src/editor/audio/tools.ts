import {
  addAudioClip,
  addVideoAudio,
  canExtractAudio,
  deleteAudioClip,
  extractClipAudio,
  MIN_CLIP_US,
  projectDurationUs,
  projectEndUs,
  splitAudioClip,
} from '@trimo/core'
import { toast } from 'sonner'
import ContentCutIcon from '~icons/material-symbols/content-cut'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import GraphicEqIcon from '~icons/material-symbols/graphic-eq'
import LibraryMusicIcon from '~icons/material-symbols/library-music'
import MicIcon from '~icons/material-symbols/mic-outline'
import MovieIcon from '~icons/material-symbols/movie-outline'
import MusicNoteIcon from '~icons/material-symbols/music-note'
import SpeedIcon from '~icons/material-symbols/speed'
import TrendingUpIcon from '~icons/material-symbols/trending-up'
import VolumeUpIcon from '~icons/material-symbols/volume-up'
import { strings } from '@/i18n/strings'
import { copyMedia, copyVideoSound, pickFiles } from '@/media/import-media'
import { removeFile } from '@/storage/opfs'
import { editorStore } from '../editor-store'
import { AudioSpeedPanel } from '../timing/speed-panel'
import { isVideoSelected } from '../tools/selected'
import type { Tool } from '../tools/types'
import { playheadUs } from '../transport'
import { AudioCleanupPanel, ClipCleanupPanel } from './cleanup-panel'
import { AudioFadePanel, FadePanel } from './fade-panel'
import { MainTrackMuteButton } from './main-track-mute-button'
import { AudioMixPanel } from './mix-panel'
import { ClipVoicePanel, AudioVoicePanel } from './voice-panel'
import { AudioVolumePanel, VolumePanel } from './volume-panel'

export const audioTools: Tool[] = [
  {
    id: 'audio',
    label: strings.audio.add,
    icon: MusicNoteIcon,
    scope: 'root',
    order: 200,
    menu: 'menu:audio',
  },
  {
    id: 'audio.music',
    label: strings.audio.music,
    icon: LibraryMusicIcon,
    scope: 'menu:audio',
    order: 100,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    onPress: async (context) => {
      context.pause()
      const files = await pickFiles({ multiple: false, accept: 'audio/*' })
      if (editorStore.state.history.present.id !== context.project.id) return
      const assets = await copyMedia(files, 'audio')
      const asset = assets[0]
      if (!asset) return
      if (asset.durationUs < MIN_CLIP_US) {
        await removeFile(asset.uri)
        return
      }
      const id = crypto.randomUUID()
      const atUs = playheadUs()
      context.edit((project) => addAudioClip(project, asset, id, atUs))
      context.select({ scope: 'audio', id })
    },
  },
  {
    id: 'audio.fromVideo',
    label: strings.audio.fromVideo,
    icon: MovieIcon,
    scope: 'menu:audio',
    order: 150,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    onPress: async (context) => {
      context.pause()
      const file = (await pickFiles({ multiple: false, accept: 'video/*' }))[0]
      if (!file || editorStore.state.history.present.id !== context.project.id)
        return
      const asset = await copyVideoSound(file)
      if (asset === 'silent') {
        toast.error(strings.audio.videoHasNoSound)
        return
      }
      if (!asset) return
      const id = crypto.randomUUID()
      context.edit((project) => addVideoAudio(project, asset, id, playheadUs()))
      context.select({ scope: 'audio', id })
    },
  },
  {
    id: 'audio.mixCheck',
    label: strings.audioMix.title,
    icon: GraphicEqIcon,
    scope: 'menu:audio',
    order: 390,
    isEnabled: ({ project }) =>
      projectEndUs(project) > 0 || project.audioClips.length > 0,
    panel: AudioMixPanel,
  },
  {
    id: 'audio.mainTrack',
    label: strings.audio.clipVolume,
    icon: VolumeUpIcon,
    scope: 'menu:audio',
    order: 400,
    isEnabled: (state) => state.project.clips.length > 0,
    panel: MainTrackMuteButton,
  },
  {
    id: 'clip.volume',
    label: strings.audio.volume,
    icon: VolumeUpIcon,
    scope: 'clip',
    order: 120,
    shortcut: ['V'],
    isEnabled: isVideoSelected,
    panel: VolumePanel,
  },
  {
    id: 'clip.fade',
    label: strings.audio.fade,
    icon: TrendingUpIcon,
    scope: 'clip',
    order: 310,
    shortcut: ['Shift+F'],
    isEnabled: isVideoSelected,
    panel: FadePanel,
  },
  {
    id: 'clip.extractAudio',
    label: strings.audio.extract,
    icon: GraphicEqIcon,
    scope: 'clip',
    order: 320,
    isEnabled: (state) =>
      state.selection !== null &&
      canExtractAudio(state.project, state.selection.id),
    onPress: (context) => {
      const clipId = context.selection?.id
      if (!clipId) return
      const id = crypto.randomUUID()
      context.edit((project) => extractClipAudio(project, clipId, id))
      context.select({ scope: 'audio', id })
    },
  },
  {
    id: 'clip.voiceFilters',
    label: strings.audio.voiceFilters,
    icon: GraphicEqIcon,
    scope: 'clip',
    order: 329,
    isEnabled: isVideoSelected,
    panel: ClipVoicePanel,
  },
  {
    id: 'clip.cleanup',
    label: strings.audio.cleanup,
    icon: MicIcon,
    scope: 'clip',
    order: 330,
    isEnabled: isVideoSelected,
    panel: ClipCleanupPanel,
  },
  {
    id: 'audio.volume',
    label: strings.audio.volume,
    icon: VolumeUpIcon,
    scope: 'audio',
    order: 110,
    shortcut: ['V'],
    panel: AudioVolumePanel,
  },
  {
    id: 'audio.split',
    label: strings.editor.split,
    icon: ContentCutIcon,
    scope: 'audio',
    order: 100,
    shortcut: ['S'],
    onPress: (context) => {
      const clipId = context.selection?.id
      if (!clipId) return
      const id = crypto.randomUUID()
      context.edit((project) =>
        splitAudioClip(project, clipId, context.playheadUs, id)
      )
    },
  },
  {
    id: 'audio.speed',
    label: strings.timing.speed,
    icon: SpeedIcon,
    scope: 'audio',
    order: 105,
    shortcut: ['Shift+S'],
    panel: AudioSpeedPanel,
  },
  {
    id: 'audio.fade',
    label: strings.audio.fade,
    icon: TrendingUpIcon,
    scope: 'audio',
    order: 120,
    shortcut: ['Shift+F'],
    panel: AudioFadePanel,
  },
  {
    id: 'audio.voiceFilters',
    label: strings.audio.voiceFilters,
    icon: GraphicEqIcon,
    scope: 'audio',
    order: 319,
    panel: AudioVoicePanel,
  },
  {
    id: 'audio.cleanup',
    label: strings.audio.cleanup,
    icon: MicIcon,
    scope: 'audio',
    order: 320,
    panel: AudioCleanupPanel,
  },
  {
    id: 'audio.delete',
    label: strings.common.delete,
    icon: DeleteIcon,
    scope: 'audio',
    order: 135,
    shortcut: ['Delete', 'Backspace'],
    tone: 'destructive',
    onPress: (context) => {
      const clipId = context.selection?.id
      if (!clipId) return
      context.edit((project) => deleteAudioClip(project, clipId))
      context.select(null)
    },
  },
]
