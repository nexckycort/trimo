import type { ToolState } from './types'

export const selectedClipOf = (state: ToolState) =>
  state.selection?.scope === 'clip'
    ? state.project.clips.find((clip) => clip.id === state.selection?.id)
    : undefined

export const isVideoSelected = (state: ToolState) => {
  const clip = selectedClipOf(state)
  return (
    clip !== undefined && state.project.assets[clip.assetId]?.kind === 'video'
  )
}

export const isReversedSelected = (state: ToolState) =>
  isVideoSelected(state) && (selectedClipOf(state)?.reversed ?? null) !== null
