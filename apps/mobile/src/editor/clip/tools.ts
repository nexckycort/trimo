import {
  canMoveClipToOverlay,
  clipAtTime,
  deleteClip,
  insertClips,
  layoutClips,
  MIN_CLIP_US,
  moveClipToOverlay,
  projectDurationUs,
  splitClip,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { strings } from '@/i18n/strings'
import { pickMedia } from '@/lib/media-import'
import { useEditor } from '../editor-store'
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
    order: 550,
    isEnabled: (state) => state.project.clips.length > 0,
    onPress: (context) => {
      selectClipAtPlayhead(context)
    },
  },
  {
    id: 'media',
    label: strings.editor.media,
    symbol: {
      ios: 'photo.badge.plus',
      android: 'add_photo_alternate',
      web: 'add_photo_alternate',
    },
    scope: 'root',
    order: 50,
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
    playheadRanges: (state) =>
      layoutClips(state.project.clips).flatMap((clip) => [
        clip.startUs + MIN_CLIP_US,
        clip.endUs - MIN_CLIP_US,
      ]),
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
    id: 'clip.overlay',
    label: strings.overlay.add,
    symbol: {
      ios: 'square.on.square',
      android: 'picture_in_picture',
      web: 'picture_in_picture',
    },
    scope: 'clip',
    order: 145,
    isEnabled: (state) => {
      const clip = state.project.clips.find(
        (item) => item.id === state.selection?.id
      )
      return clip !== undefined && canMoveClipToOverlay(state.project, clip)
    },
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      const overlayId = randomUUID()
      context.edit((current) => moveClipToOverlay(current, id, overlayId))
      context.select({ scope: 'overlay', id: overlayId })
    },
  },
  {
    id: 'clip.animation',
    label: strings.clipAnimation.title,
    symbol: { ios: 'sparkles', android: 'animation', web: 'animation' },
    scope: 'clip',
    order: 125,
    get panel() {
      return ClipAnimationPanel
    },
  },
  {
    id: 'clip.delete',
    label: strings.common.delete,
    symbol: { ios: 'trash', android: 'delete', web: 'delete' },
    scope: 'clip',
    order: 135,
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      const index = context.project.clips.findIndex((clip) => clip.id === id)
      context.edit((current) => deleteClip(current, id))
      context.select(null)
      if (context.playing.get()) void context.pause()
      const placed = layoutClips(useEditor.getState().history.present.clips)
      context.playheadUs.set(index > 0 ? (placed[index - 1]?.endUs ?? 0) : 0)
    },
  },
]
