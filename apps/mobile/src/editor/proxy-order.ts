import {
  type Asset,
  clipDurationUs,
  type Project,
  pictureAssets,
} from '@trimo/core'

export const proxyOrder = (
  project: Project
): { videos: Asset[]; earlyId: string | undefined } => {
  const assets = pictureAssets(project)
  const videos = Object.values(assets).filter((asset) => asset.kind === 'video')
  const first = project.clips[0]
  const main = first && !first.reversed ? assets[first.assetId] : undefined
  if (!first || main?.kind !== 'video')
    return { videos, earlyId: videos[0]?.id }
  const endUs = clipDurationUs(first)
  const overlay = project.overlays.reduce<
    Project['overlays'][number] | undefined
  >(
    (best, item) =>
      item.startUs < (best?.startUs ?? endUs) &&
      item.assetId !== main.id &&
      assets[item.assetId]?.kind === 'video'
        ? item
        : best,
    undefined
  )
  const layer = overlay && assets[overlay.assetId]
  if (!layer && videos[0] === main) return { videos, earlyId: main.id }
  return {
    videos: [
      main,
      ...(layer ? [layer] : []),
      ...videos.filter((asset) => asset !== main && asset !== layer),
    ],
    earlyId: layer?.id ?? main.id,
  }
}
