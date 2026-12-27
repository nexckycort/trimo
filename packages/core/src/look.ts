import {
  filterIntensityOf,
  setClipFilter,
  setClipFilterIntensity,
} from './filters.ts'
import type {
  Adjustments,
  BlendMode,
  Chroma,
  ClipLut,
  Lut,
  Mask,
} from './look-schema.ts'
import { normalizeMask } from './mask.ts'
import type { Clip, FilterKind, Overlay, Project } from './project.ts'

export const NEUTRAL_ADJUSTMENTS: Adjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  tint: 0,
  sharpen: 0,
  fade: 0,
  vignette: 0,
}

export const ADJUSTMENT_KEYS = [
  'brightness',
  'contrast',
  'saturation',
  'exposure',
  'highlights',
  'shadows',
  'temperature',
  'tint',
  'sharpen',
  'fade',
  'vignette',
] as const satisfies readonly (keyof Adjustments)[]

export type AdjustmentKey = (typeof ADJUSTMENT_KEYS)[number]

export const adjustmentRange = (key: AdjustmentKey) =>
  key === 'sharpen' || key === 'fade' ? 'unit' : 'signed'

export const DEFAULT_CHROMA: Chroma = {
  color: '#00ff00',
  similarity: 0.4,
  smoothness: 0.08,
  spill: 0.1,
}

export const DEFAULT_LUT_INTENSITY = 1

export type LookTarget = { kind: 'clip' | 'overlay'; id: string }

export const adjustmentsOf = (item: Clip | Overlay) =>
  item.adjust ?? NEUTRAL_ADJUSTMENTS

export const isNeutral = (adjust: Adjustments) =>
  ADJUSTMENT_KEYS.every((key) => adjust[key] === 0)

export const setAdjustment = (
  project: Project,
  target: LookTarget,
  key: AdjustmentKey,
  value: number
): Project => {
  const next = Math.min(
    1,
    Math.max(adjustmentRange(key) === 'unit' ? 0 : -1, value)
  )
  return updateLook(project, target, (item) => {
    const current = adjustmentsOf(item)
    if (current[key] === next) return item
    return { ...item, adjust: { ...current, [key]: next } }
  })
}

export const setAdjustments = (
  project: Project,
  target: LookTarget,
  adjust: Adjustments
): Project =>
  updateLook(project, target, (item) =>
    sameFields(adjustmentsOf(item), adjust) ? item : { ...item, adjust }
  )

export const resetAdjustments = (
  project: Project,
  target: LookTarget
): Project => setAdjustments(project, target, NEUTRAL_ADJUSTMENTS)

export const setAdjustmentsForAllClips = (
  project: Project,
  adjust: Adjustments
): Project => {
  const same = (clip: Clip) => sameFields(adjustmentsOf(clip), adjust)
  if (project.clips.every(same)) return project
  return {
    ...project,
    clips: project.clips.map((clip) =>
      same(clip) ? clip : { ...clip, adjust }
    ),
  }
}

export const addLut = (project: Project, lut: Lut): Project => {
  if (project.luts?.[lut.id]) return project
  return { ...project, luts: { ...project.luts, [lut.id]: lut } }
}

export const setClipLut = (
  project: Project,
  clipId: string,
  lut: ClipLut | null
): Project => {
  if (lut && !project.luts?.[lut.lutId]) return project
  return updateClip(project, clipId, (clip) =>
    sameFields(clip.lut ?? null, lut) ? clip : { ...clip, lut }
  )
}

export const chooseClipFilter = (
  project: Project,
  clipId: string,
  filter: FilterKind | null
): Project => setClipLut(setClipFilter(project, clipId, filter), clipId, null)

export const chooseClipLut = (
  project: Project,
  clipId: string,
  lut: ClipLut
): Project => {
  if (!project.luts?.[lut.lutId]) return project
  return setClipLut(setClipFilter(project, clipId, null), clipId, lut)
}

export const applyHslLut = (
  project: Project,
  clipId: string,
  lut: Lut,
  supersededLutId: string | null
): Project => {
  if (!project.clips.some((clip) => clip.id === clipId)) return project
  const graded = chooseClipLut(addLut(project, lut), clipId, {
    lutId: lut.id,
    intensity: 1,
  })
  if (
    supersededLutId === null ||
    supersededLutId === lut.id ||
    !graded.luts?.[supersededLutId] ||
    graded.clips.some((clip) => clip.lut?.lutId === supersededLutId)
  )
    return graded
  const luts = { ...graded.luts }
  delete luts[supersededLutId]
  return { ...graded, luts }
}

export const copyClipLookToAll = (
  project: Project,
  clipId: string
): Project => {
  const source = project.clips.find((clip) => clip.id === clipId)
  if (!source) return project
  return project.clips.reduce(
    (current, clip) =>
      source.lut
        ? chooseClipLut(current, clip.id, source.lut)
        : setClipFilterIntensity(
            chooseClipFilter(current, clip.id, source.filter),
            clip.id,
            filterIntensityOf(source)
          ),
    project
  )
}

export const setOverlayChroma = (
  project: Project,
  overlayId: string,
  chroma: Chroma | null
): Project =>
  updateOverlay(project, overlayId, (overlay) =>
    sameFields(overlay.chroma ?? null, chroma)
      ? overlay
      : { ...overlay, chroma }
  )

export const setMask = (
  project: Project,
  target: LookTarget,
  mask: Mask | null
): Project => {
  const next = mask && normalizeMask(mask)
  return updateLook(project, target, (item) =>
    sameFields(item.mask ? normalizeMask(item.mask) : null, next)
      ? item
      : { ...item, mask: next }
  )
}

export const copyClipMaskToAll = (
  project: Project,
  clipId: string
): Project => {
  const source = project.clips.find((clip) => clip.id === clipId)
  if (!source) return project
  return project.clips.reduce(
    (current, clip) =>
      setMask(current, { kind: 'clip', id: clip.id }, source.mask ?? null),
    project
  )
}

export const setOverlayBlend = (
  project: Project,
  overlayId: string,
  blend: BlendMode
): Project =>
  updateOverlay(project, overlayId, (overlay) =>
    (overlay.blend ?? 'normal') === blend ? overlay : { ...overlay, blend }
  )

const updateLook = (
  project: Project,
  target: LookTarget,
  change: <T extends Clip | Overlay>(item: T) => T
) =>
  target.kind === 'clip'
    ? updateClip(project, target.id, change)
    : updateOverlay(project, target.id, change)

export const updateClip = (
  project: Project,
  clipId: string,
  change: (clip: Clip) => Clip
): Project => {
  const clip = project.clips.find((candidate) => candidate.id === clipId)
  if (!clip) return project
  const next = change(clip)
  if (next === clip) return project
  return {
    ...project,
    clips: project.clips.map((item) => (item === clip ? next : item)),
  }
}

const updateOverlay = (
  project: Project,
  overlayId: string,
  change: (overlay: Overlay) => Overlay
): Project => {
  const overlay = project.overlays.find(
    (candidate) => candidate.id === overlayId
  )
  if (!overlay) return project
  const next = change(overlay)
  if (next === overlay) return project
  return {
    ...project,
    overlays: project.overlays.map((item) => (item === overlay ? next : item)),
  }
}

const sameFields = (
  a: Readonly<Record<string, unknown>> | null,
  b: Readonly<Record<string, unknown>> | null
) =>
  a === b ||
  (a !== null &&
    b !== null &&
    Object.keys({ ...a, ...b }).every((key) => a[key] === b[key]))
