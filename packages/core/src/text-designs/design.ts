import type { Decoration } from '../decorations.ts'
import type { TextBox } from '../project.ts'
import type {
  BlockTextLayer,
  DecorationLayer,
  TextBlockLayer,
} from '../text-template-layers.ts'

export const TEXT_DESIGN_CATEGORIES = [
  'trends',
  'vlog',
  'titles',
  'christmas',
  'minimal',
] as const
export type TextDesignCategory = (typeof TEXT_DESIGN_CATEGORIES)[number]

export type DesignTextLayer = Omit<BlockTextLayer, 'words'>
export type DesignLayer = DesignTextLayer | DecorationLayer

export type TextDesignShape = {
  id: string
  category: TextDesignCategory
  layers: readonly DesignLayer[]
}

const none = { kind: 'none', durationUs: 400_000 } as const
const still = { kind: 'none', speed: 1 } as const

export const fade = { kind: 'fade', durationUs: 300_000 } as const
export const pop = { kind: 'pop', durationUs: 400_000 } as const
export const bounce = { kind: 'bounce', durationUs: 600_000 } as const
export const zoom = { kind: 'zoom', durationUs: 400_000 } as const
export const blur = { kind: 'blur', durationUs: 500_000 } as const
export const spin = { kind: 'spin', durationUs: 500_000 } as const
export const slideUp = { kind: 'slideUp', durationUs: 450_000 } as const
export const slideDown = { kind: 'slideDown', durationUs: 450_000 } as const
export const slideLeft = { kind: 'slideLeft', durationUs: 450_000 } as const
export const slideRight = { kind: 'slideRight', durationUs: 450_000 } as const
export const typewriter = {
  kind: 'typewriter',
  durationUs: 1_000_000,
} as const

type Spot = Pick<DesignTextLayer, 'x' | 'y' | 'size' | 'color'>

export const words = (
  look: Spot & Pick<DesignTextLayer, 'font'> & Partial<DesignTextLayer>
): DesignTextLayer => ({
  kind: 'blockText',
  background: look.box !== undefined,
  align: 'center',
  stroke: null,
  shadow: false,
  rotation: 0,
  animIn: none,
  animOut: fade,
  animLoop: still,
  ...look,
})

export const decoration = (
  name: Decoration,
  look: Spot & Partial<DecorationLayer>
): DecorationLayer => ({
  kind: 'decoration',
  decoration: name,
  stroke: null,
  shadow: false,
  rotation: 0,
  animIn: none,
  animOut: fade,
  animLoop: still,
  ...look,
})

export const box = (
  color: string,
  radius = 0.12,
  lines = false
): { box: TextBox } => ({ box: { color, radius, lines } })

export const designLayers = (
  design: Pick<TextDesignShape, 'layers'>,
  samples: readonly string[]
): readonly TextBlockLayer[] => {
  const slots = design.layers.filter((layer) => layer.kind === 'blockText')
  return design.layers.map((layer) =>
    layer.kind === 'decoration'
      ? layer
      : { ...layer, words: samples[slots.indexOf(layer)] ?? '' }
  )
}

export const textDesignSlots = (design: Pick<TextDesignShape, 'layers'>) =>
  design.layers.filter((layer) => layer.kind === 'blockText').length
