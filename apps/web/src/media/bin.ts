import {
  addAudioClip,
  audioClipEndUs,
  insertClips,
  type Project,
  removeAssets,
  usedAssetIds,
} from '@trimo/core'

export const binAssets = (project: Project) => {
  const used = usedAssetIds(project)
  return Object.values(project.assets).filter((asset) => !used.has(asset.id))
}

export const addFromBin = (
  project: Project,
  assetId: string,
  newClipId: string,
  atUs = Number.MAX_SAFE_INTEGER
): Project => {
  const asset = project.assets[assetId]
  if (!asset) return project
  if (asset.kind === 'audio')
    return addAudioClip(
      project,
      asset,
      newClipId,
      atUs === Number.MAX_SAFE_INTEGER ? audioEndUs(project) : atUs
    )
  return insertClips(project, [{ clipId: newClipId, asset }], atUs)
}

export const removeFromBin = (project: Project, assetIds: readonly string[]) =>
  removeAssets(project, assetIds)

const audioEndUs = (project: Project) =>
  project.audioClips.reduce(
    (end, clip) => Math.max(end, audioClipEndUs(clip)),
    0
  )
