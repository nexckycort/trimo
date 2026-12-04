import {
  clipAtTime,
  deleteClip,
  insertClips,
  projectDurationUs,
  splitClip,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { strings } from '@/i18n/strings'
import { pickMedia } from '@/lib/media-import'
import type { Tool, ToolPressContext } from '../tools/types'
import { ClipAnimationPanel } from './animation-panel'

export const selectClipAtPlayhead = (context: ToolPressContext) => {
  const clip =
    clipAtTime(context.project, context.playheadUs.get()) ??
    context.project.clips.at(-1)
  if (clip) context.select({ scope: 'clip', id: clip.id })
  return clip
}

export const clipTools: Tool[] = [
  {
    id: 'edit',
    label: strings.editor.edit,
    symbol: { ios: 'film', android: 'movie_edit', web: 'movie_edit' },
    scope: 'root',
    order: 100,
    isEnabled: (state) => state.project.clips.length > 0,
    onPress: (context) => {
      selectClipAtPlayhead(context)
    },
  },
  {
    id: 'media',
    label: strings.editor.add,
    symbol: { ios: 'plus', android: 'add', web: 'add' },
    scope: 'root',
    order: 900,
    onPress: async (context) => {
      const assets = await pickMedia()
      context.edit((current) =>
        insertClips(
          current,
          assets.map((asset) => ({ clipId: randomUUID(), asset })),
          context.playheadUs.get()
        )
      )
    },
  },
  {
    id: 'clip.split',
    label: strings.editor.split,
    symbol: { ios: 'scissors', android: 'content_cut', web: 'content_cut' },
    scope: 'clip',
    order: 100,
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    onPress: (context) => {
      const next = splitClip(
        context.project,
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
    id: 'clip.animation',
    label: strings.clipAnimation.title,
    symbol: { ios: 'sparkles', android: 'animation', web: 'animation' },
    scope: 'clip',
    order: 140,
    panel: ClipAnimationPanel,
  },
  {
    id: 'clip.delete',
    label: strings.common.delete,
    symbol: { ios: 'trash', android: 'delete', web: 'delete' },
    scope: 'clip',
    order: 110,
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.edit((current) => deleteClip(current, id))
      context.select(null)
    },
  },
]
