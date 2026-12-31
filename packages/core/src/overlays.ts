import type { Asset, Overlay, Project, Transform } from './project.ts'
import {
  clamp,
  IMAGE_CLIP_US,
  MIN_CLIP_US,
  projectEndUs,
  type TrimEdge,
} from './timeline.ts'

export const MIN_OVERLAY_SCALE = 0.05
export const MAX_OVERLAY_SCALE = 4

export const DEFAULT_TRANSFORM: Transform = {
  x: 0.5,
  y: 0.5,
  scale: 0.5,
  rotation: 0,
  opacity: 1,
}

export const overlayEndUs = (overlay: Overlay) =>
  overlay.startUs + overlay.outUs - overlay.inUs

export const addOverlay = (
  project: Project,
  asset: Asset,
  overlayId: string,
  atUs: number
): Project => addOverlays(project, [{ asset, overlayId }], atUs)

export const canOverlay = (asset: Asset) =>
  asset.kind === 'image' ||
  (asset.kind === 'video' && asset.durationUs >= MIN_CLIP_US)

export const addOverlays = (
  project: Project,
  items: readonly { asset: Asset; overlayId: string }[],
  atUs: number
): Project => {
  const durationUs = projectEndUs(project)
  if (durationUs < MIN_CLIP_US) return project
  const valid = items.filter((item) => canOverlay(item.asset))
  if (!valid.length) return project
  const startUs = clamp(Math.round(atUs), 0, durationUs - MIN_CLIP_US)
  const assets = { ...project.assets }
  const overlays = valid.map(({ asset, overlayId }) => {
    assets[asset.id] = asset
    return {
      id: overlayId,
      assetId: asset.id,
      startUs,
      inUs: 0,
      outUs: asset.kind === 'image' ? IMAGE_CLIP_US : asset.durationUs,
      transform: DEFAULT_TRANSFORM,
      keyframes: [],
      volume: 1,
    }
  })
  return { ...project, assets, overlays: [...project.overlays, ...overlays] }
}

export const moveOverlay = (
  project: Project,
  overlayId: string,
  startUs: number
): Project =>
  updateOverlay(project, overlayId, (overlay) => ({
    ...overlay,
    startUs: Math.max(0, Math.round(startUs)),
  }))

export const overlayTrimRangeUs = (
  overlay: Overlay,
  asset: Asset | undefined,
  edge: TrimEdge
) => {
  const lengthUs = overlay.outUs - overlay.inUs
  const isVideo = asset?.kind === 'video'
  const lowestInUs = overlay.cutout?.inUs ?? 0
  const highestOutUs = overlay.cutout?.outUs ?? asset?.durationUs ?? 0
  if (edge === 'start')
    return {
      minUs: -(isVideo
        ? Math.min(overlay.inUs - lowestInUs, overlay.startUs)
        : overlay.startUs),
      maxUs: lengthUs - MIN_CLIP_US,
    }
  return {
    minUs: MIN_CLIP_US - lengthUs,
    maxUs: isVideo ? highestOutUs - overlay.outUs : Infinity,
  }
}

export const trimOverlay = (
  project: Project,
  overlayId: string,
  edge: TrimEdge,
  deltaUs: number
): Project =>
  updateOverlay(project, overlayId, (overlay) => {
    const asset = project.assets[overlay.assetId]
    const range = overlayTrimRangeUs(overlay, asset, edge)
    const appliedUs = clamp(Math.round(deltaUs), range.minUs, range.maxUs)
    if (appliedUs === 0) return overlay
    if (edge === 'end') return { ...overlay, outUs: overlay.outUs + appliedUs }
    const keyframes = overlay.keyframes.map((keyframe) => ({
      ...keyframe,
      offsetUs: keyframe.offsetUs - appliedUs,
    }))
    if (asset?.kind === 'video')
      return {
        ...overlay,
        startUs: overlay.startUs + appliedUs,
        inUs: overlay.inUs + appliedUs,
        keyframes,
      }
    return {
      ...overlay,
      startUs: overlay.startUs + appliedUs,
      outUs: overlay.outUs - appliedUs,
      keyframes,
    }
  })

export const setOverlayTransform = (
  project: Project,
  overlayId: string,
  patch: Partial<Transform>
): Project =>
  updateOverlay(project, overlayId, (overlay) => ({
    ...overlay,
    transform: patchTransform(overlay.transform, patch),
  }))

export const patchTransform = (
  current: Transform,
  patch: Partial<Transform>
): Transform => {
  const next = {
    x: clamp(finiteOr(patch.x, current.x), 0, 1),
    y: clamp(finiteOr(patch.y, current.y), 0, 1),
    scale: clamp(
      finiteOr(patch.scale, current.scale),
      MIN_OVERLAY_SCALE,
      MAX_OVERLAY_SCALE
    ),
    rotation: normalizeRotation(finiteOr(patch.rotation, current.rotation)),
    opacity: clamp(finiteOr(patch.opacity, current.opacity), 0, 1),
  }
  return TRANSFORM_FIELDS.every((field) => next[field] === current[field])
    ? current
    : next
}

export const setOverlayVolume = (
  project: Project,
  overlayId: string,
  volume: number
): Project =>
  updateOverlay(project, overlayId, (overlay) => ({
    ...overlay,
    volume: clamp(volume, 0, 1),
  }))

export const reorderOverlay = (
  project: Project,
  overlayId: string,
  offset: number
): Project => {
  const index = project.overlays.findIndex(
    (overlay) => overlay.id === overlayId
  )
  const target = project.overlays[index]
  if (!target) return project
  const rest = project.overlays.filter((overlay) => overlay !== target)
  const nextIndex = clamp(index + Math.round(offset), 0, rest.length)
  if (nextIndex === index) return project
  return {
    ...project,
    overlays: [...rest.slice(0, nextIndex), target, ...rest.slice(nextIndex)],
  }
}

export const replaceOverlayMedia = (
  project: Project,
  overlayId: string,
  asset: Asset
): Project => {
  const target = project.overlays.find((overlay) => overlay.id === overlayId)
  if (!target || asset.kind === 'audio' || asset.id === target.assetId)
    return project
  const lengthUs = target.outUs - target.inUs
  const outUs =
    asset.kind === 'image' ? lengthUs : Math.min(asset.durationUs, lengthUs)
  if (outUs < MIN_CLIP_US) return project
  const replaced: Overlay = {
    ...target,
    assetId: asset.id,
    inUs: 0,
    outUs,
    ...(target.cutout && { cutout: null }),
  }
  return {
    ...project,
    assets: { ...project.assets, [asset.id]: asset },
    overlays: project.overlays.map((overlay) =>
      overlay === target ? replaced : overlay
    ),
  }
}

export const deleteOverlay = (project: Project, overlayId: string): Project => {
  const overlays = project.overlays.filter(
    (overlay) => overlay.id !== overlayId
  )
  if (overlays.length === project.overlays.length) return project
  return { ...project, overlays }
}

const TRANSFORM_FIELDS = ['x', 'y', 'scale', 'rotation', 'opacity'] as const

export const finiteOr = (value: number | undefined, fallback: number) =>
  value !== undefined && Number.isFinite(value) ? value : fallback

export const normalizeRotation = (degrees: number) => {
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 ? 180 : wrapped
}

export const updateOverlay = (
  project: Project,
  overlayId: string,
  change: (overlay: Overlay) => Overlay
): Project => {
  const target = project.overlays.find((overlay) => overlay.id === overlayId)
  if (!target) return project
  const next = change(target)
  if (
    next.startUs === target.startUs &&
    next.inUs === target.inUs &&
    next.outUs === target.outUs &&
    next.volume === target.volume &&
    next.transform === target.transform &&
    next.keyframes === target.keyframes
  )
    return project
  return {
    ...project,
    overlays: project.overlays.map((overlay) =>
      overlay === target ? next : overlay
    ),
  }
}
