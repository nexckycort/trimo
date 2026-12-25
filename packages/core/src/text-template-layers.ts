import { Schema } from 'effect'
import {
  DECORATION_FONT,
  DECORATIONS,
  decorationGlyph,
  decorationOf,
} from './decorations.ts'
import { evaluateTextPlacement } from './keyframes.ts'
import {
  type Project,
  TextAnimation,
  TextBox,
  TextLoop,
  TextOverlay,
} from './project.ts'
import { blockMembers, isInTextBlock } from './text-block.ts'
import { textLoopOf, textRotationOf } from './text.ts'

const Rotation = Schema.Finite.check(
  Schema.isBetween({ minimum: -180, maximum: 180 })
)

const lookFields = {
  color: TextOverlay.fields.color,
  stroke: TextOverlay.fields.stroke,
  shadow: TextOverlay.fields.shadow,
  size: TextOverlay.fields.size,
  rotation: Rotation,
  animIn: TextAnimation,
  animOut: TextAnimation,
  animLoop: TextLoop,
}

const wordFields = {
  ...lookFields,
  font: TextOverlay.fields.font,
  background: TextOverlay.fields.background,
  box: Schema.optionalKey(TextBox),
  align: TextOverlay.fields.align,
}

const spotFields = { x: Schema.Finite, y: Schema.Finite }

const PlainTextLayer = Schema.Struct({
  kind: Schema.Literal('text'),
  ...wordFields,
})
export type PlainTextLayer = typeof PlainTextLayer.Type

const BlockTextLayer = Schema.Struct({
  kind: Schema.Literal('blockText'),
  words: Schema.String.check(Schema.isMinLength(1)),
  ...spotFields,
  ...wordFields,
})
export type BlockTextLayer = typeof BlockTextLayer.Type

const DecorationLayer = Schema.Struct({
  kind: Schema.Literal('decoration'),
  decoration: Schema.Literals(DECORATIONS),
  ...spotFields,
  ...lookFields,
})
export type DecorationLayer = typeof DecorationLayer.Type

export const TextTemplateLayer = Schema.Union([
  PlainTextLayer,
  BlockTextLayer,
  DecorationLayer,
])
export type TextTemplateLayer = typeof TextTemplateLayer.Type
export type TextBlockLayer = BlockTextLayer | DecorationLayer
export type TextTemplateLayers = readonly [
  TextTemplateLayer,
  ...TextTemplateLayer[],
]

export const blockLayersOf = (
  layers: readonly TextTemplateLayer[]
): readonly TextBlockLayer[] =>
  layers.flatMap((layer) => (layer.kind === 'text' ? [] : [layer]))

const lookOf = (text: TextOverlay, size: number) => ({
  color: text.color,
  stroke: text.stroke,
  shadow: text.shadow,
  size,
  rotation: textRotationOf(text),
  animIn: text.animIn,
  animOut: text.animOut,
  animLoop: textLoopOf(text),
})

const wordLookOf = (text: TextOverlay, size: number) => ({
  ...lookOf(text, size),
  font: text.font,
  background: text.background,
  ...(text.box && { box: text.box }),
  align: text.align,
})

export const textTemplateLayerOf = (
  text: TextOverlay,
  timeUs: number
): PlainTextLayer => ({
  kind: 'text',
  ...wordLookOf(text, evaluateTextPlacement(text, timeUs).size),
})

export const templateLayersOf = (
  project: Project,
  textId: string,
  timeUs: number
): TextTemplateLayers | undefined => {
  const text = project.texts.find((candidate) => candidate.id === textId)
  if (!text) return undefined
  if (!isInTextBlock(text)) return [textTemplateLayerOf(text, timeUs)]
  const members = blockMembers(project.texts, textId)
  const center = centerAt(members, timeUs)
  const aspect = project.canvas.width / project.canvas.height
  const [first, ...rest] = members.map((member) =>
    blockLayerOf(member, timeUs, center, aspect)
  )
  return first && [first, ...rest]
}

const blockLayerOf = (
  member: TextOverlay,
  timeUs: number,
  center: { x: number; y: number },
  aspect: number
): TextBlockLayer => {
  const placement = evaluateTextPlacement(member, timeUs)
  const spot = {
    x: (placement.x - center.x) * aspect,
    y: placement.y - center.y,
  }
  const decoration = decorationOf(member)
  if (decoration)
    return {
      kind: 'decoration',
      decoration,
      ...spot,
      ...lookOf(member, placement.size),
    }
  return {
    kind: 'blockText',
    words: member.text,
    ...spot,
    ...wordLookOf(member, placement.size),
  }
}

const centerAt = (members: readonly TextOverlay[], timeUs: number) => {
  const spots = members.map((member) => evaluateTextPlacement(member, timeUs))
  return {
    x: middleOf(spots.map((spot) => spot.x)),
    y: middleOf(spots.map((spot) => spot.y)),
  }
}

const middleOf = (values: readonly number[]) =>
  (Math.min(...values) + Math.max(...values)) / 2

export const layerText = (layer: TextBlockLayer) =>
  layer.kind === 'decoration'
    ? {
        text: decorationGlyph(layer.decoration),
        font: DECORATION_FONT,
        background: false,
        align: 'center' as const,
      }
    : {
        text: layer.words,
        font: layer.font,
        background: layer.background,
        ...(layer.box && { box: layer.box }),
        align: layer.align,
      }

export const mainLayerOf = (layers: readonly TextTemplateLayer[]) =>
  layers.find((layer) => layer.kind !== 'decoration')
