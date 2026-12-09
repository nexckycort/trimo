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
