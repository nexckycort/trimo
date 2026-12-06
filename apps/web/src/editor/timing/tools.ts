import {
  clipAtTime,
  duplicateClip,
  insertFreezeFrame,
  projectDurationUs,
  replaceClipMedia,
  unreverseClip,
} from '@trimo/core'
import { toast } from 'sonner'
import AcUnitIcon from '~icons/material-symbols/ac-unit'
import ContentCopyIcon from '~icons/material-symbols/content-copy'
import FastRewindIcon from '~icons/material-symbols/fast-rewind'
import SpeedIcon from '~icons/material-symbols/speed'
import SwapHorizIcon from '~icons/material-symbols/swap-horiz'
import { strings } from '@/i18n/strings'
import { copyMedia, pickFiles } from '@/media/import-media'
import { removeFile } from '@/storage/opfs'
import { editorStore } from '../editor-store'
import { isReversedSelected, isVideoSelected } from '../tools/selected'
import type { Tool, ToolPressContext } from '../tools/types'
import { freezeFrameAt } from './freeze-frame'
import { SpeedPanel } from './speed-panel'

export const timingTools: Tool[] = [
  {
    id: 'clip.speed',
    label: strings.timing.speed,
    icon: SpeedIcon,
    scope: 'clip',
    order: 150,
    shortcut: ['shift+s'],
    isEnabled: isVideoSelected,
    panel: SpeedPanel,
  },
  {
    id: 'clip.reverse',
    label: strings.timing.reverse,
    icon: FastRewindIcon,
    scope: 'clip',
    order: 170,
    shortcut: ['r'],
    isEnabled: isReversedSelected,
    disabledHint: strings.webTools.comingSoon,
    onPress: (context) => {
      const id = context.selection?.id
      if (id) context.edit((current) => unreverseClip(current, id))
    },
  },
  {
    id: 'clip.freeze',
    label: strings.timing.freeze,
    icon: AcUnitIcon,
    scope: 'clip',
    order: 190,
    shortcut: ['f'],
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    onPress: (context) => freezeFrame(context),
  },
  {
    id: 'clip.duplicate',
    label: strings.timing.duplicate,
    icon: ContentCopyIcon,
    scope: 'clip',
    order: 210,
    shortcut: ['d'],
    onPress: (context) => {
      const id = context.selection?.id
      if (id)
        context.edit((current) =>
          duplicateClip(current, id, crypto.randomUUID())
        )
    },
  },
  {
    id: 'clip.replace',
    label: strings.timing.replace,
    icon: SwapHorizIcon,
    scope: 'clip',
    order: 230,
    shortcut: ['shift+r'],
    onPress: (context) => replaceMedia(context),
  },
]

const freezeFrame = async (context: ToolPressContext) => {
  context.pause()
  const clip = clipAtTime(context.project, context.playheadUs)
  if (!clip) return
  const progress = toast.loading(strings.webTools.freezing)
  const still = await freezeFrameAt(
    context.project,
    clip,
    context.playheadUs
  ).catch(() => null)
  toast.dismiss(progress)
  if (!still) {
    toast.error(strings.timing.freezeFailed)
    return
  }
  const present = editorStore.state.history.present
  if (
    present.id !== context.project.id ||
    clipAtTime(present, context.playheadUs)?.id !== clip.id
  ) {
    if (still.id !== clip.assetId) await removeFile(still.uri)
    return
  }
  context.edit((current) =>
    insertFreezeFrame(current, context.playheadUs, still, {
      clipId: crypto.randomUUID(),
      splitId: crypto.randomUUID(),
    })
  )
}

const replaceMedia = async (context: ToolPressContext) => {
  const id = context.selection?.id
  if (!id) return
  context.pause()
  const files = await pickFiles({ multiple: false, accept: 'video/*,image/*' })
  if (editorStore.state.history.present.id !== context.project.id) return
  const [asset] = await copyMedia(files)
  if (!asset) return
  const present = editorStore.state.history.present
  const updated = replaceClipMedia(present, id, asset)
  if (updated === present) {
    await removeFile(asset.uri)
    return
  }
  context.edit(() => updated)
}
