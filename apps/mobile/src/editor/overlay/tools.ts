import {
  addOverlay,
  deleteOverlay,
  MIN_CLIP_US,
  projectDurationUs,
  reorderOverlay,
  replaceOverlayMedia,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { strings } from '@/i18n/strings'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { pickOneMedia } from '@/lib/media-import'
import type { Tool, ToolState } from '../tools/types'
import { OverlayOpacityPanel, OverlayVolumePanel } from './overlay-panels'

export const overlayTools: Tool[] = [
  {
    id: 'overlay',
    label: strings.overlay.add,
    symbol: {
      ios: 'square.on.square',
      android: 'picture_in_picture',
      web: 'picture_in_picture',
    },
    scope: 'root',
    order: 400,
    isEnabled: (state) => projectDurationUs(state.project) >= MIN_CLIP_US,
    onPress: async (context) => {
      const asset = await pickOneMedia()
      if (!asset) return
      const overlayId = randomUUID()
      context.edit((current) =>
        addOverlay(current, asset, overlayId, context.playheadUs.get())
      )
      context.select({ scope: 'overlay', id: overlayId })
    },
  },
  {
    id: 'overlay.opacity',
    label: strings.overlay.opacity,
    symbol: {
      ios: 'circle.lefthalf.filled',
      android: 'opacity',
      web: 'opacity',
    },
    scope: 'overlay',
    order: 100,
    panel: OverlayOpacityPanel,
  },
  {
    id: 'overlay.volume',
    label: strings.audio.volume,
    symbol: { ios: 'speaker.wave.2', android: 'volume_up', web: 'volume_up' },
    scope: 'overlay',
    order: 200,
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
    symbol: {
      ios: 'arrow.triangle.2.circlepath',
      android: 'swap_horiz',
      web: 'swap_horiz',
    },
    scope: 'overlay',
    order: 250,
    onPress: async (context) => {
      const id = context.selection?.id
      if (!id) return
      await context.pause()
      const asset = await pickOneMedia()
      if (!asset) return
      if (replaceOverlayMedia(context.project, id, asset) === context.project) {
        deleteMediaFiles([asset])
        return
      }
      context.edit((current) => replaceOverlayMedia(current, id, asset))
    },
  },
  {
    id: 'overlay.back',
    label: strings.overlay.sendBack,
    symbol: {
      ios: 'square.2.layers.3d.bottom.filled',
      android: 'flip_to_back',
      web: 'flip_to_back',
    },
    scope: 'overlay',
    order: 300,
    isEnabled: (state) => overlayIndex(state) > 0,
    onPress: (context) => {
      const id = context.selection?.id
      if (id) context.edit((current) => reorderOverlay(current, id, -1))
    },
  },
  {
    id: 'overlay.forward',
    label: strings.overlay.bringForward,
    symbol: {
      ios: 'square.2.layers.3d.top.filled',
      android: 'flip_to_front',
      web: 'flip_to_front',
    },
    scope: 'overlay',
    order: 310,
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
    symbol: { ios: 'trash', android: 'delete', web: 'delete' },
    scope: 'overlay',
    order: 1000,
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.edit((current) => deleteOverlay(current, id))
      context.select(null)
    },
  },
]

const overlayIndex = (state: ToolState) =>
  state.project.overlays.findIndex(
    (overlay) => overlay.id === state.selection?.id
  )

const selectedOverlay = (state: ToolState) =>
  state.project.overlays[overlayIndex(state)]
