import {
  type Asset,
  canvasFor,
  createProject,
  type Project,
  toEngineTimeline,
} from '@trimo/core'
import { addFromBin, binAssets } from './bin'

export const sourceAsset = (project: Project, assetId: string | null) =>
  assetId === null
    ? null
    : (binAssets(project).find((asset) => asset.id === assetId) ?? null)

export const sourceProject = (asset: Asset, fps: number): Project => ({
  ...addFromBin(
    {
      ...createProject({ id: 'source', name: '', now: 0 }),
      assets: { [asset.id]: asset },
    },
    asset.id,
    'source'
  ),
  canvas: canvasFor(asset, fps),
})

export const sourceTimeline = (asset: Asset, fps: number) =>
  toEngineTimeline(
    sourceProject(asset, fps),
    {},
    {},
    { allowAudioWithoutMain: true }
  )
