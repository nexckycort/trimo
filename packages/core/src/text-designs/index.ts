import { CHRISTMAS_DESIGNS } from './christmas.ts'
import type { TextDesignShape } from './design.ts'
import { MINIMAL_DESIGNS } from './minimal.ts'
import { TITLE_DESIGNS } from './titles.ts'
import { TREND_DESIGNS } from './trends.ts'
import { VLOG_DESIGNS } from './vlog.ts'

export {
  type DesignLayer,
  designLayers,
  TEXT_DESIGN_CATEGORIES,
  type TextDesignCategory,
  textDesignSlots,
} from './design.ts'

const DESIGNS = [
  ...TREND_DESIGNS,
  ...VLOG_DESIGNS,
  ...TITLE_DESIGNS,
  ...CHRISTMAS_DESIGNS,
  ...MINIMAL_DESIGNS,
] as const

export type TextDesignId = (typeof DESIGNS)[number]['id']
export type TextDesign = TextDesignShape & { id: TextDesignId }

export const TEXT_DESIGNS: readonly TextDesign[] = DESIGNS
