import { addAudioClip } from './audio.ts'
import type { Asset, Project } from './project.ts'
import { insertClips } from './timeline.ts'

export const addImported = (
  project: Project,
  assets: readonly Asset[],
  newId: () => string,
  atUs = Number.MAX_SAFE_INTEGER
) => {
  const withVisuals = insertClips(
    project,
    assets
      .filter((asset) => asset.kind !== 'audio')
      .map((asset) => ({ clipId: newId(), asset })),
    atUs
  )
  return assets
    .filter((asset) => asset.kind === 'audio')
    .reduce(
      (placed, asset) => ({
        startUs: placed.startUs + asset.durationUs,
        project: addAudioClip(placed.project, asset, newId(), placed.startUs),
      }),
      { startUs: 0, project: withVisuals }
    ).project
}

export const addAssets = (
  project: Project,
  assets: readonly Asset[]
): Project => {
  const added = assets.filter((asset) => !project.assets[asset.id])
  if (added.length === 0) return project
  return {
    ...project,
    assets: {
      ...project.assets,
      ...Object.fromEntries(added.map((asset) => [asset.id, asset])),
    },
  }
}

export const removeAssets = (
  project: Project,
  ids: readonly string[]
): Project => {
  const removed = new Set(ids)
  if (![...ids].some((id) => project.assets[id])) return project
  return {
    ...project,
    assets: Object.fromEntries(
      Object.entries(project.assets).filter(([id]) => !removed.has(id))
    ),
  }
}
