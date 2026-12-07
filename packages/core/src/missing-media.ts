import type { Project } from './project.ts'

export type MediaUser = {
  scope: 'clip' | 'overlay' | 'audio'
  id: string
  index: number
}

export const usersOfMedia = (
  project: Project,
  uris: readonly string[],
  previewUris: Readonly<Record<string, string>> = {}
): MediaUser[] => {
  const unreadable = new Set(uris)
  const isUnreadable = (assetId: string | undefined) => {
    const asset = assetId === undefined ? undefined : project.assets[assetId]
    return (
      asset !== undefined &&
      (unreadable.has(asset.uri) ||
        unreadable.has(previewUris[asset.id] ?? asset.uri))
    )
  }
  return [
    ...project.clips.flatMap((clip, index) =>
      isUnreadable(clip.assetId) || isUnreadable(clip.reversed?.assetId)
        ? [{ scope: 'clip' as const, id: clip.id, index }]
        : []
    ),
    ...project.overlays.flatMap((overlay, index) =>
      isUnreadable(overlay.assetId) ||
      isUnreadable(overlay.cutout?.matteAssetId)
        ? [{ scope: 'overlay' as const, id: overlay.id, index }]
        : []
    ),
    ...project.audioClips.flatMap((clip, index) =>
      isUnreadable(clip.assetId)
        ? [{ scope: 'audio' as const, id: clip.id, index }]
        : []
    ),
  ]
}
