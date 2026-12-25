import type { ToolState } from '../tools/types'

export const clipHasSize = (state: ToolState) => {
  const clip = state.project.clips.find(
    (candidate) => candidate.id === state.selection?.id
  )
  const asset = clip && state.project.assets[clip.assetId]
  return asset !== undefined && asset.width > 0 && asset.height > 0
}
