import { toggleBrandFont } from './brand-kit.ts'
import type { BrandLibrary } from './brand-library.ts'
import { parseCube, resampleCube, STORED_LUT_SIZE } from './cube-lut.ts'
import {
  HSL_BANDS,
  hslBandChanged,
  type HslBand,
  type HslRecipe,
} from './hsl.ts'
import type { Mask } from './look-schema.ts'
import { type LookTarget, setMask } from './look.ts'
import { maskPlacement, type MaskPlacement } from './mask.ts'
import type { Project } from './project.ts'

export type LiveMask = MaskPlacement & { feather: number }

export const maskOf = (project: Project, target: LookTarget): Mask | null =>
  (target.kind === 'clip' ? project.clips : project.overlays).find(
    (item) => item.id === target.id
  )?.mask ?? null

export const liveMask = (mask: Mask): LiveMask => ({
  ...maskPlacement(mask),
  feather: mask.feather,
})

export const placeMask = (
  project: Project,
  target: LookTarget,
  placed: Partial<LiveMask>
): Project => {
  const mask = maskOf(project, target)
  return mask ? setMask(project, target, { ...mask, ...placed }) : project
}

export const prepareLut = (source: string, filename: string) => {
  const parsed = parseCube(source)
  if (parsed._tag !== 'Ok') return null
  return {
    lut: resampleCube(parsed.lut, Math.min(parsed.lut.size, STORED_LUT_SIZE)),
    name: (parsed.lut.title ?? filename.replace(/\.cube$/i, '')).slice(0, 40),
  }
}

export const hslLutName = (
  recipe: HslRecipe,
  labels: Record<HslBand, string>
) => {
  const name = HSL_BANDS.filter((band) => hslBandChanged(recipe[band.id]))
    .map((band) => labels[band.id])
    .join(' + ')
  return `HSL · ${name}`.slice(0, 40)
}

export const forgetBrandFont = (
  library: BrandLibrary,
  font: string
): BrandLibrary =>
  library.kits.some((kit) => kit.fonts.includes(font))
    ? {
        ...library,
        kits: library.kits.map((kit) =>
          kit.fonts.includes(font) ? toggleBrandFont(kit, font) : kit
        ),
      }
    : library
