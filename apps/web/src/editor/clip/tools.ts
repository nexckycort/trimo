import {
  canMoveClipToOverlay,
  clipAtTime,
  deleteClip,
  moveClipToOverlay,
  projectDurationUs,
  splitClip,
} from '@trimo/core'
import AddIcon from '~icons/material-symbols/add'
import AnimationIcon from '~icons/material-symbols/animation'
import ContentCutIcon from '~icons/material-symbols/content-cut'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import MovieEditIcon from '~icons/material-symbols/movie-edit-outline'
import PictureInPictureIcon from '~icons/material-symbols/picture-in-picture'
import { strings } from '@/i18n/strings'
import { importMedia, pickFiles } from '@/media/import-media'
import { editorStore } from '../editor-store'
import { selectedClipOf } from '../tools/selected'
import type { Tool } from '../tools/types'
import { ClipAnimationPanel } from './animation-panel'

export const clipTools: Tool[] = [
  {
    id: 'edit',
    label: strings.editor.edit,
    icon: MovieEditIcon,
    scope: 'root',
    order: 100,
    shortcut: ['e'],
    isEnabled: (state) => state.project.clips.length > 0,
    onPress: (context) => {
      const clip =
        clipAtTime(context.project, context.playheadUs) ??
        context.project.clips.at(-1)
      if (clip) context.select({ scope: 'clip', id: clip.id })
    },
  },
  {
    id: 'media',
    label: strings.editor.add,
    icon: AddIcon,
    scope: 'root',
    order: 900,
    shortcut: ['i'],
    onPress: async (context) => {
      context.pause()
      const files = await pickFiles({ multiple: true })
      if (editorStore.state.history.present.id === context.project.id)
        await importMedia(files, context.playheadUs)
    },
  },
  {
    id: 'clip.split',
    label: strings.editor.split,
    icon: ContentCutIcon,
    scope: 'clip',
    order: 100,
    shortcut: ['s'],
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    onPress: (context) =>
      context.edit((current) =>
        splitClip(current, context.playheadUs, crypto.randomUUID())
      ),
  },
  {
    id: 'clip.overlay',
    label: strings.overlay.add,
    icon: PictureInPictureIcon,
    scope: 'clip',
    order: 105,
    shortcut: ['o'],
    isEnabled: (state) => {
      const clip = selectedClipOf(state)
      return clip !== undefined && canMoveClipToOverlay(state.project, clip)
    },
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      const overlayId = crypto.randomUUID()
      context.edit((current) => moveClipToOverlay(current, id, overlayId))
      context.select({ scope: 'overlay', id: overlayId })
    },
  },
  {
    id: 'clip.delete',
    label: strings.common.delete,
    icon: DeleteIcon,
    scope: 'clip',
    order: 110,
    shortcut: ['delete', 'backspace'],
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.edit((current) => deleteClip(current, id))
      context.select(null)
    },
  },
  {
    id: 'clip.animation',
    label: strings.clipAnimation.title,
    icon: AnimationIcon,
    scope: 'clip',
    order: 140,
    shortcut: ['shift+a'],
    panel: ClipAnimationPanel,
  },
]
