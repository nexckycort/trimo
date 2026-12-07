import {
  addOverlay,
  deleteOverlay,
  MIN_CLIP_US,
  projectDurationUs,
  reorderOverlay,
  replaceOverlayMedia,
} from '@trimo/core'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import FlipToBackIcon from '~icons/material-symbols/flip-to-back'
import FlipToFrontIcon from '~icons/material-symbols/flip-to-front'
import OpacityIcon from '~icons/material-symbols/opacity'
import PictureInPictureIcon from '~icons/material-symbols/picture-in-picture'
import SwapHorizIcon from '~icons/material-symbols/swap-horiz'
import VolumeUpIcon from '~icons/material-symbols/volume-up'
import { strings } from '@/i18n/strings'
import { copyMedia, pickFiles } from '@/media/import-media'
import { removeFile } from '@/storage/opfs'
import { editorStore } from '../editor-store'
import type { Tool, ToolPressContext, ToolState } from '../tools/types'
import { OverlayOpacityPanel, OverlayVolumePanel } from './overlay-panels'

export const overlayTools: Tool[] = [
  {
    id: 'overlay',
    label: strings.overlay.add,
    icon: PictureInPictureIcon,
    scope: 'root',
    order: 400,
    shortcut: ['o'],
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_CLIP_US,
    onPress: async (context) => {
      context.pause()
      const files = await pickFiles({ multiple: false, accept: VISUAL_ACCEPT })
      if (editorStore.state.history.present.id !== context.project.id) return
      const asset = (await copyMedia(files))[0]
      if (!asset) return
      const overlayId = crypto.randomUUID()
      context.edit((current) =>
        addOverlay(current, asset, overlayId, context.playheadUs)
      )
      context.select({ scope: 'overlay', id: overlayId })
    },
  },
  {
    id: 'overlay.opacity',
    label: strings.overlay.opacity,
    icon: OpacityIcon,
    scope: 'overlay',
    order: 100,
    shortcut: ['o'],
    panel: OverlayOpacityPanel,
  },
  {
    id: 'overlay.volume',
    label: strings.audio.volume,
    icon: VolumeUpIcon,
    scope: 'overlay',
    order: 200,
    shortcut: ['v'],
    isEnabled: (state) => {
      const overlay = selectedOverlay(state)
      return (
        overlay !== undefined &&
        state.project.assets[overlay.assetId]?.kind === 'video'
      )
    },
    panel: OverlayVolumePanel,
  },
  {
    id: 'overlay.replace',
    label: strings.timing.replace,
    icon: SwapHorizIcon,
    scope: 'overlay',
    order: 250,
    shortcut: ['shift+r'],
    onPress: (context) => replaceMedia(context),
  },
  {
    id: 'overlay.back',
    label: strings.overlay.sendBack,
    icon: FlipToBackIcon,
    scope: 'overlay',
    order: 300,
    shortcut: ['['],
    isEnabled: (state) => overlayIndex(state) > 0,
    onPress: (context) => {
      const id = context.selection?.id
      if (id) context.edit((current) => reorderOverlay(current, id, -1))
    },
  },
  {
    id: 'overlay.forward',
    label: strings.overlay.bringForward,
    icon: FlipToFrontIcon,
    scope: 'overlay',
    order: 310,
    shortcut: [']'],
    isEnabled: (state) => {
      const index = overlayIndex(state)
      return index >= 0 && index < state.project.overlays.length - 1
    },
    onPress: (context) => {
      const id = context.selection?.id
      if (id) context.edit((current) => reorderOverlay(current, id, 1))
    },
  },
  {
    id: 'overlay.delete',
    label: strings.common.delete,
    icon: DeleteIcon,
    scope: 'overlay',
    order: 1000,
    shortcut: ['delete', 'backspace'],
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.edit((current) => deleteOverlay(current, id))
      context.select(null)
    },
  },
]

const VISUAL_ACCEPT = 'video/*,image/*'

const replaceMedia = async (context: ToolPressContext) => {
  const id = context.selection?.id
  if (!id) return
  context.pause()
  const files = await pickFiles({ multiple: false, accept: VISUAL_ACCEPT })
  if (editorStore.state.history.present.id !== context.project.id) return
  const [asset] = await copyMedia(files)
  if (!asset) return
  const present = editorStore.state.history.present
  const updated = replaceOverlayMedia(present, id, asset)
  if (updated === present) {
    await removeFile(asset.uri)
    return
  }
  context.edit(() => updated)
}

const overlayIndex = (state: ToolState) =>
  state.project.overlays.findIndex(
    (overlay) => overlay.id === state.selection?.id
  )

const selectedOverlay = (state: ToolState) =>
  state.project.overlays[overlayIndex(state)]
