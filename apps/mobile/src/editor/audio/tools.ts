import {
  addAudioClip,
  addVideoAudio,
  audioClipEndUs,
  canExtractAudio,
  deleteAudioClip,
  extractClipAudio,
  MIN_CLIP_US,
  projectDurationUs,
  projectEndUs,
  splitAudioClip,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { pickAudio, pickVideoSound } from '@/lib/media-import'
import { AudioSpeedPanel } from '../timing/speed-panel'
import { SPEED_SYMBOL } from '../timing/speed-symbol'
import { isVideoSelected } from '../timing/tools'
import { deleteTool } from '../tools/media-actions'
import type { Tool } from '../tools/types'
import { AudioCleanupPanel, ClipCleanupPanel } from './cleanup-panels'
import { AudioFadePanel, ClipFadePanel } from './fade-panels'
import { AudioMixPanel } from './mix-panel'
import { ClipVoicePanel, AudioVoicePanel } from './voice-panel'
import { AudioVolumePanel, ClipVolumePanel } from './volume-panels'

const FADE_SYMBOL = {
  ios: 'chart.line.uptrend.xyaxis',
  android: 'trending_up',
  web: 'trending_up',
} as const

const CLEANUP_SYMBOL = {
  ios: 'mic',
  android: 'mic',
  web: 'mic',
} as const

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
    id: 'audio.fromVideo',
    label: strings.audio.fromVideo,
    symbol: { ios: 'film', android: 'movie', web: 'movie' },
    scope: 'menu:audio',
    order: 150,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    onPress: async (context) => {
      await context.pause()
      const asset = await pickVideoSound()
      if (!asset) return
      if (asset === 'silent') {
        toast(strings.audio.videoHasNoSound)
        return
      }
      const clipId = randomUUID()
      context.edit((current) =>
        addVideoAudio(current, asset, clipId, context.playheadUs.get())
      )
      context.select({ scope: 'audio', id: clipId })
    },
  },
  {
    id: 'audio.mixCheck',
    label: strings.audioMix.tool,
    symbol: { ios: 'waveform', android: 'graphic_eq', web: 'graphic_eq' },
    scope: 'menu:audio',
    order: 390,
    isEnabled: (state) =>
      projectEndUs(state.project) > 0 || state.project.audioClips.length > 0,
    get panel() {
      return AudioMixPanel
    },
    snapPoints: [270, 430],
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
    order: 120,
    isEnabled: isVideoSelected,
    get panel() {
      return ClipVolumePanel
    },
  },
  {
    id: 'clip.fade',
    label: strings.audio.fade,
    symbol: FADE_SYMBOL,
    scope: 'clip',
    order: 310,
    isEnabled: isVideoSelected,
    get panel() {
      return ClipFadePanel
    },
  },
  {
    id: 'clip.extractAudio',
    label: strings.audio.extract,
    symbol: {
      ios: 'waveform',
      android: 'graphic_eq',
      web: 'graphic_eq',
    },
    scope: 'clip',
    order: 320,
    isEnabled: (state) =>
      state.selection !== null &&
      canExtractAudio(state.project, state.selection.id),
    onPress: (context) => {
      const clipId = context.selection?.id
      if (!clipId) return
      const audioClipId = randomUUID()
      context.edit((current) => extractClipAudio(current, clipId, audioClipId))
      context.select({ scope: 'audio', id: audioClipId })
    },
  },
  {
    id: 'clip.voiceFilters',
    label: strings.audio.voiceFilters,
    symbol: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
    scope: 'clip',
    order: 329,
    isEnabled: isVideoSelected,
    get panel() {
      return ClipVoicePanel
    },
    snapPoints: [360],
  },
  {
    id: 'clip.cleanup',
    label: strings.audio.cleanup,
    symbol: CLEANUP_SYMBOL,
    scope: 'clip',
    order: 330,
    isEnabled: isVideoSelected,
    get panel() {
      return ClipCleanupPanel
    },
    snapPoints: [260],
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
    order: 110,
    get panel() {
      return AudioVolumePanel
    },
  },
  {
    id: 'audio.split',
    label: strings.editor.split,
    symbol: { ios: 'scissors', android: 'content_cut', web: 'content_cut' },
    scope: 'audio',
    order: 100,
    playheadRanges: (state) =>
      state.project.audioClips.flatMap((clip) =>
        clip.id === state.selection?.id
          ? [clip.startUs + MIN_CLIP_US, audioClipEndUs(clip) - MIN_CLIP_US]
          : []
      ),
    onPress: (context) => {
      const clipId = context.selection?.id
      if (!clipId) return
      const next = splitAudioClip(
        context.project,
        clipId,
        context.playheadUs.get(),
        randomUUID()
      )
      if (next === context.project) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        return
      }
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      context.edit(() => next)
    },
  },
  {
    id: 'audio.speed',
    label: strings.timing.speed,
    symbol: SPEED_SYMBOL,
    scope: 'audio',
    order: 105,
    get panel() {
      return AudioSpeedPanel
    },
  },
  {
    id: 'audio.fade',
    label: strings.audio.fade,
    symbol: FADE_SYMBOL,
    scope: 'audio',
    order: 120,
    get panel() {
      return AudioFadePanel
    },
  },
  {
    id: 'audio.voiceFilters',
    label: strings.audio.voiceFilters,
    symbol: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
    scope: 'audio',
    order: 319,
    get panel() {
      return AudioVoicePanel
    },
    snapPoints: [360],
  },
  {
    id: 'audio.cleanup',
    label: strings.audio.cleanup,
    symbol: CLEANUP_SYMBOL,
    scope: 'audio',
    order: 320,
    get panel() {
      return AudioCleanupPanel
    },
    snapPoints: [420],
  },
  deleteTool('audio', 135, deleteAudioClip),
]
