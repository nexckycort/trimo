import {
  clipAtTime,
  duplicateClip,
  insertFreezeFrame,
  projectDurationUs,
  replaceClipMedia,
} from '@trimo/core'
import { toast } from 'sonner'
import AcUnitIcon from '~icons/material-symbols/ac-unit'
import ContentCopyIcon from '~icons/material-symbols/content-copy'
import FastRewindIcon from '~icons/material-symbols/fast-rewind'
import SpeedIcon from '~icons/material-symbols/speed'
import SwapHorizIcon from '~icons/material-symbols/swap-horiz'
import { strings } from '@/i18n/strings'
import { copyMedia, pickFiles } from '@/media/import-media'
import { reportError } from '@/nexo/nexo'
import { removeFile } from '@/storage/opfs'
import { editorStore } from '../editor-store'
import { isVideoSelected } from '../tools/selected'
import type { Tool, ToolPressContext } from '../tools/types'
import { freezeFrameAt } from './freeze-frame'
import { toggleReverse } from './reverse'
import { ClipSpeedPanel } from './speed-panel'

export const timingTools: Tool[] = [
  {
    id: 'clip.speed',
    label: strings.timing.speed,
    icon: SpeedIcon,
    scope: 'clip',
    order: 110,
    shortcut: ['Shift+S'],
    isEnabled: isVideoSelected,
    panel: ClipSpeedPanel,
  },
  {
    id: 'clip.reverse',
    label: strings.timing.reverse,
    icon: FastRewindIcon,
    scope: 'clip',
    order: 170,
    shortcut: ['R'],
    isEnabled: isVideoSelected,
    onPress: (context) => toggleReverse(context),
  },
  {
    id: 'clip.freeze',
    label: strings.timing.freeze,
    icon: AcUnitIcon,
    scope: 'clip',
    order: 190,
    shortcut: ['F'],
    isEnabled: (state) => projectDurationUs(state.project) > 0,
    onPress: async (context) => {
      await freezeFrame(context)
    },
  },
  {
    id: 'clip.duplicate',
    label: strings.timing.duplicate,
    icon: ContentCopyIcon,
    scope: 'clip',
    order: 210,
    shortcut: ['D'],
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
    shortcut: ['Shift+R'],
    onPress: (context) => replaceMedia(context),
  },
]

export const freezeFrame = async (
  context: ToolPressContext,
  cancel?: AbortSignal
) => {
  cancel?.throwIfAborted()
  context.pause()
  const clip = clipAtTime(context.project, context.playheadUs)
  if (!clip) return undefined
  const progress = toast.loading(strings.webTools.freezing)
  const still = await freezeFrameAt(
    context.project,
    clip,
    context.playheadUs
  ).catch((error: unknown) => {
    if (!cancel?.aborted) reportError(error, { area: 'freeze-frame' })
    return null
  })
  toast.dismiss(progress)
  if (!still) {
    toast.error(strings.timing.freezeFailed)
    return undefined
  }
  const present = editorStore.state.history.present
  if (
    cancel?.aborted ||
    present.id !== context.project.id ||
    clipAtTime(present, context.playheadUs)?.id !== clip.id
  ) {
    if (still.id !== clip.assetId) await removeFile(still.uri)
    return undefined
  }
  const clipId = crypto.randomUUID()
  context.edit((current) =>
    insertFreezeFrame(current, context.playheadUs, still, {
      clipId,
      splitId: crypto.randomUUID(),
    })
  )
  return editorStore.state.history.present.clips.some(
    (item) => item.id === clipId
  )
    ? clipId
    : undefined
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
