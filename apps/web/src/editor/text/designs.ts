import {
  applyTextBlock,
  designLayers,
  type Project,
  TEXT_DESIGNS,
  type TextBlockLayer,
  type TextDesign,
  type TextDesignId,
} from '@trimo/core'
import { strings } from '@/i18n/strings'

export const FIRST_DESIGN: TextDesignId = 'stackedTags'

const LAYERS = new Map<string, readonly TextBlockLayer[]>(
  TEXT_DESIGNS.map((design) => [
    design.id,
    designLayers(design, strings.textDesigns.words[design.id]),
  ])
)

export const layersOfDesign = (id: TextDesign['id']) => LAYERS.get(id) ?? []

export const applyDesign = (
  project: Project,
  textId: string,
  id: TextDesign['id'],
  timeUs: number
) =>
  applyTextBlock(project, textId, layersOfDesign(id), {
    timeUs,
    placeholder: strings.text.placeholder,
  })
