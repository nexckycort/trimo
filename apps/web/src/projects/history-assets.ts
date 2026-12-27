import { type Asset, decodeProjectSummary, type Project } from '@trimo/core'
import { decodeHistory } from '@trimo/core/undo-history'

export const historyAssets = (history: string | null, project: Project) => {
  const saved = decodeHistory(history, project)
  const removed = new Map<string, Asset>()
  for (const step of [...saved.past, ...saved.future]) {
    const decoded = decodeProjectSummary(step)
    if (decoded._tag !== 'Ok' || decoded.summary.id !== project.id) continue
    Object.values(decoded.summary.assets).forEach((asset) => {
      if (!project.assets[asset.id]) removed.set(asset.id, asset)
    })
  }
  return [...removed.values()]
}
