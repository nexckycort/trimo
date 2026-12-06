import { filterSegmentsOf, layoutClips } from '@trimo/core'
import type { ToolState } from './types'

export const selectedClipOf = (state: ToolState) =>
  state.selection?.scope === 'clip'
    ? state.project.clips.find((clip) => clip.id === state.selection?.id)
    : undefined

export const selectedClipStartUs = (state: ToolState) =>
  layoutClips(state.project.clips).find(
    (clip) => clip.id === state.selection?.id
  )?.startUs ?? 0

export const selectedClipEndUs = (state: ToolState) =>
  layoutClips(state.project.clips).find(
    (clip) => clip.id === state.selection?.id
  )?.endUs ?? 0

export const selectedOverlayOf = (state: ToolState) =>
  state.selection?.scope === 'overlay'
    ? state.project.overlays.find(
        (overlay) => overlay.id === state.selection?.id
      )
    : undefined

export const selectedFilterOf = (state: ToolState) =>
  state.selection?.scope === 'filter'
    ? filterSegmentsOf(state.project).find(
        (filter) => filter.id === state.selection?.id
      )
    : undefined

export const isVideoSelected = (state: ToolState) => {
  const clip = selectedClipOf(state)
  return (
    clip !== undefined && state.project.assets[clip.assetId]?.kind === 'video'
  )
}

export const hasVisualSize = (state: ToolState) => {
  const item = selectedClipOf(state) ?? selectedOverlayOf(state)
  const asset = item && state.project.assets[item.assetId]
  return asset !== undefined && asset.width > 0 && asset.height > 0
}
