import {
  clipAtTime,
  deleteClip,
  projectDurationUs,
  splitClip,
} from '@trimo/core'
import AddIcon from '~icons/material-symbols/add'
import ContentCutIcon from '~icons/material-symbols/content-cut'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import MovieEditIcon from '~icons/material-symbols/movie-edit-outline'
import { strings } from '@/i18n/strings'
import { importMedia, pickFiles } from '@/media/import-media'
import { editorStore } from '../editor-store'
import type { Tool } from '../tools/types'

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
]
