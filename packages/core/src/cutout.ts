import type { Asset, Cutout, Overlay, Project } from './project.ts'
import { clamp, soundOnlyAssetIds } from './timeline.ts'

export const MAX_CUTOUT_US = 60_000_000
export const DEFAULT_CUTOUT_FEATHER = 0.3

export type CutoutRange = Omit<Cutout, 'matteAssetId'>

export const cutoutSource = (project: Project, overlay: Overlay) => {
  const asset = project.assets[overlay.assetId]
  if (asset?.kind === 'image')
    return { asset, range: { inUs: 0, outUs: 0 }, key: matteKey(asset, 0, 0) }
  if (asset?.kind !== 'video') return undefined
  return {
    asset,
    range: { inUs: overlay.inUs, outUs: overlay.outUs },
    key: matteKey(asset, overlay.inUs, overlay.outUs),
  }
}

export const canCutout = (project: Project, overlay: Overlay) => {
  const source = cutoutSource(project, overlay)
  return (
    source !== undefined &&
    (overlay.cutout != null ||
      source.range.outUs - source.range.inUs <= MAX_CUTOUT_US)
  )
}

export const applyCutout = (
  project: Project,
  overlayId: string,
  matte: Asset,
  range: CutoutRange
): Project => {
  const overlay = project.overlays.find((item) => item.id === overlayId)
  const source = overlay && project.assets[overlay.assetId]
  if (!overlay || !source || source.kind === 'audio') return project
  if (
    source.kind === 'video' &&
    (range.inUs > overlay.inUs || range.outUs < overlay.outUs)
  )
    return project
  if (overlay.cutout?.matteAssetId === matte.id) return project
  return {
    ...replaceOverlay(project, overlay, {
      ...overlay,
      cutout: { matteAssetId: matte.id, inUs: range.inUs, outUs: range.outUs },
    }),
    assets: { ...project.assets, [matte.id]: matte },
  }
}

export const removeCutout = (project: Project, overlayId: string): Project => {
  const overlay = project.overlays.find((item) => item.id === overlayId)
  if (!overlay?.cutout) return project
  return replaceOverlay(project, overlay, { ...overlay, cutout: null })
}

export const setCutoutFeather = (
  project: Project,
  overlayId: string,
  feather: number
): Project => {
  const overlay = project.overlays.find((item) => item.id === overlayId)
  const next = Math.round(clamp(feather, 0, 1) * 100) / 100
  if (!overlay || cutoutFeatherOf(overlay) === next) return project
  return replaceOverlay(project, overlay, { ...overlay, cutoutFeather: next })
}

export const cutoutFeatherOf = (overlay: Overlay) =>
  overlay.cutoutFeather ?? DEFAULT_CUTOUT_FEATHER

export const matteAssetIds = (project: Project) =>
  new Set(
    project.overlays.flatMap((overlay) => overlay.cutout?.matteAssetId ?? [])
  )

export const mediaAssets = (project: Project) =>
  assetsWithout(project, matteAssetIds(project))

export const pictureAssets = (project: Project) =>
  assetsWithout(
    project,
    new Set([...matteAssetIds(project), ...soundOnlyAssetIds(project)])
  )

const assetsWithout = (project: Project, hidden: ReadonlySet<string>) => {
  if (hidden.size === 0) return project.assets
  return Object.fromEntries(
    Object.entries(project.assets).filter(([id]) => !hidden.has(id))
  )
}

const matteKey = (asset: Asset, inUs: number, outUs: number) =>
  `matte-${asset.id}-${inUs}-${outUs}`

const replaceOverlay = (
  project: Project,
  target: Overlay,
  next: Overlay
): Project => ({
  ...project,
  overlays: project.overlays.map((overlay) =>
    overlay === target ? next : overlay
  ),
})
