import {
  addCaptionCues,
  addText,
  applyTextTemplate,
  rotateText,
  setTextAnimation,
  setTextLoop,
  setTextPlacementAt,
  TextAnimation,
  TextBox,
  TextLoop,
  TextStroke,
  TEXT_TEMPLATES,
  removeCaptions,
  restyleCaptions,
  CAPTION_STYLE_IDS,
  type Asset,
  replaceClipMedia,
  replaceOverlayMedia,
  styleText,
  styleTextRange,
  moveText,
  trimText,
  type Project,
  type TextStyle,
} from '@trimo/core'
import { Schema } from 'effect'
import { Id, MediaRef, TimeUs, type WireMediaRef } from './parts.ts'

const TextStyleSchema = Schema.Struct({
  text: Schema.optionalKey(Schema.String),
  size: Schema.optionalKey(Schema.Number),
  color: Schema.optionalKey(Schema.String),
  background: Schema.optionalKey(Schema.Boolean),
  box: Schema.optionalKey(Schema.NullOr(TextBox)),
  font: Schema.optionalKey(Schema.String),
  align: Schema.optionalKey(Schema.Literals(['left', 'center', 'right'])),
  shadow: Schema.optionalKey(Schema.Boolean),
  stroke: Schema.optionalKey(Schema.Union([TextStroke, Schema.Null])),
})
export const ReplaceMedia = Schema.Struct({
  op: Schema.Literal('replace_media'),
  target: Schema.Struct({ kind: Schema.Literals(['clip', 'overlay']), id: Id }),
  media: MediaRef,
})
export const AddText = Schema.Struct({
  op: Schema.Literal('add_text'),
  text: Schema.String,
  startUs: TimeUs,
  id: Schema.optionalKey(Id),
  endUs: Schema.optionalKey(TimeUs),
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  size: Schema.optionalKey(Schema.Number),
  color: Schema.optionalKey(Schema.String),
  background: Schema.optionalKey(Schema.Boolean),
  box: Schema.optionalKey(Schema.NullOr(TextBox)),
  font: Schema.optionalKey(Schema.String),
  align: Schema.optionalKey(Schema.Literals(['left', 'center', 'right'])),
  template: Schema.optionalKey(
    Schema.Literals(TEXT_TEMPLATES.map((template) => template.id))
  ),
  stroke: Schema.optionalKey(Schema.Union([TextStroke, Schema.Null])),
  shadow: Schema.optionalKey(Schema.Boolean),
  rotation: Schema.optionalKey(Schema.Number),
  animIn: Schema.optionalKey(TextAnimation),
  animOut: Schema.optionalKey(TextAnimation),
  animLoop: Schema.optionalKey(TextLoop),
})
export const UpdateText = Schema.Struct({
  op: Schema.Literal('update_text'),
  textId: Id,
  text: Schema.optionalKey(Schema.String),
  startUs: Schema.optionalKey(TimeUs),
  endUs: Schema.optionalKey(TimeUs),
  atUs: Schema.optionalKey(TimeUs),
  color: Schema.optionalKey(Schema.String),
  font: Schema.optionalKey(Schema.String),
  align: Schema.optionalKey(Schema.Literals(['left', 'center', 'right'])),
  background: Schema.optionalKey(Schema.Boolean),
  box: Schema.optionalKey(Schema.NullOr(TextBox)),
  shadow: Schema.optionalKey(Schema.Boolean),
  stroke: Schema.optionalKey(Schema.Union([TextStroke, Schema.Null])),
  style: Schema.optionalKey(TextStyleSchema),
  template: Schema.optionalKey(
    Schema.Literals(TEXT_TEMPLATES.map((template) => template.id))
  ),
  x: Schema.optionalKey(Schema.Number),
  y: Schema.optionalKey(Schema.Number),
  size: Schema.optionalKey(Schema.Number),
  rotation: Schema.optionalKey(Schema.Number),
  animIn: Schema.optionalKey(TextAnimation),
  animOut: Schema.optionalKey(TextAnimation),
  animLoop: Schema.optionalKey(TextLoop),
})
export const StyleTextRange = Schema.Struct({
  op: Schema.Literal('style_text_range'),
  textId: Id,
  start: Schema.Int,
  end: Schema.Int,
  font: Schema.optionalKey(Schema.String),
  color: Schema.optionalKey(Schema.String),
  sizeScale: Schema.optionalKey(Schema.Number),
})
export const SetCaptions = Schema.Struct({
  op: Schema.Literal('set_captions'),
  remove: Schema.optionalKey(Schema.Boolean),
  cues: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({ text: Schema.String, startUs: TimeUs, endUs: TimeUs })
    )
  ),
  style: Schema.optionalKey(Schema.Literals(CAPTION_STYLE_IDS)),
})
export const textMediaSchemas = [
  ReplaceMedia,
  AddText,
  UpdateText,
  StyleTextRange,
  SetCaptions,
] as const
export type TextMediaOp = (typeof textMediaSchemas)[number]['Type']
export const handleTextMedia = (
  project: Project,
  op: TextMediaOp,
  media: (ref: WireMediaRef) => Asset | undefined,
  newId: () => string
): Project => {
  if (op.op === 'replace_media') {
    const asset = media(op.media)
    if (!asset) return project
    return op.target.kind === 'clip'
      ? replaceClipMedia(project, op.target.id, asset)
      : replaceOverlayMedia(project, op.target.id, asset)
  }
  if (op.op === 'add_text') {
    const style: TextStyle = {
      text: op.text,
      ...(op.size !== undefined && { size: op.size }),
      ...(op.color !== undefined && { color: op.color }),
      ...(op.background !== undefined && { background: op.background }),
      ...(op.box !== undefined && { box: op.box }),
      ...(op.font !== undefined && { font: op.font }),
      ...(op.align !== undefined && { align: op.align }),
      ...(op.stroke !== undefined && { stroke: op.stroke }),
      ...(op.shadow !== undefined && { shadow: op.shadow }),
    }
    const id = op.id ?? newId()
    const added = addText(project, id, op.startUs, op.text)
    const templated = op.template
      ? applyTextTemplate(added, id, op.template)
      : added
    const styled = Object.keys(style).length
      ? styleText(templated, id, style)
      : templated
    const placed =
      op.x !== undefined || op.y !== undefined || op.size !== undefined
        ? setTextPlacementAt(styled, id, op.startUs, {
            ...(op.x !== undefined && { x: op.x }),
            ...(op.y !== undefined && { y: op.y }),
            ...(op.size !== undefined && { size: op.size }),
          })
        : styled
    const rotated =
      op.rotation === undefined ? placed : rotateText(placed, id, op.rotation)
    const animatedIn = op.animIn
      ? setTextAnimation(rotated, id, 'in', op.animIn)
      : rotated
    const animatedOut = op.animOut
      ? setTextAnimation(animatedIn, id, 'out', op.animOut)
      : animatedIn
    const animated = op.animLoop
      ? setTextLoop(animatedOut, id, op.animLoop)
      : animatedOut
    const text = animated.texts.at(-1)
    return op.endUs !== undefined && text
      ? trimText(animated, text.id, 'end', op.endUs - text.endUs)
      : animated
  }
  if (op.op === 'update_text') {
    const style: TextStyle = {
      ...(op.text !== undefined && { text: op.text }),
      ...(op.style?.size !== undefined && { size: op.style.size }),
      ...(op.style?.color !== undefined && { color: op.style.color }),
      ...(op.style?.background !== undefined && {
        background: op.style.background,
      }),
      ...(op.style?.box !== undefined && { box: op.style.box }),
      ...(op.style?.font !== undefined && { font: op.style.font }),
      ...(op.style?.align !== undefined && { align: op.style.align }),
      ...(op.style?.shadow !== undefined && { shadow: op.style.shadow }),
      ...(op.style?.stroke !== undefined && { stroke: op.style.stroke }),
      ...(op.color !== undefined && { color: op.color }),
      ...(op.font !== undefined && { font: op.font }),
      ...(op.align !== undefined && { align: op.align }),
      ...(op.background !== undefined && { background: op.background }),
      ...(op.box !== undefined && { box: op.box }),
      ...(op.shadow !== undefined && { shadow: op.shadow }),
      ...(op.stroke !== undefined && { stroke: op.stroke }),
    }
    const styled = Object.keys(style).length
      ? styleText(project, op.textId, style)
      : project
    const templated = op.template
      ? applyTextTemplate(styled, op.textId, op.template)
      : styled
    const placed =
      op.x !== undefined || op.y !== undefined || op.size !== undefined
        ? setTextPlacementAt(
            templated,
            op.textId,
            op.atUs ??
              templated.texts.find((item) => item.id === op.textId)?.startUs ??
              0,
            {
              ...(op.x !== undefined && { x: op.x }),
              ...(op.y !== undefined && { y: op.y }),
              ...(op.size !== undefined && { size: op.size }),
            }
          )
        : templated
    const rotated =
      op.rotation === undefined
        ? placed
        : rotateText(placed, op.textId, op.rotation)
    const animatedIn = op.animIn
      ? setTextAnimation(rotated, op.textId, 'in', op.animIn)
      : rotated
    const animatedOut = op.animOut
      ? setTextAnimation(animatedIn, op.textId, 'out', op.animOut)
      : animatedIn
    const animated = op.animLoop
      ? setTextLoop(animatedOut, op.textId, op.animLoop)
      : animatedOut
    const moved =
      op.startUs === undefined
        ? animated
        : moveText(animated, op.textId, op.startUs)
    return op.endUs === undefined
      ? moved
      : trimText(
          moved,
          op.textId,
          'end',
          op.endUs -
            (moved.texts.find((item) => item.id === op.textId)?.endUs ??
              op.endUs)
        )
  }
  if (op.op === 'style_text_range')
    return styleTextRange(project, op.textId, op.start, op.end, {
      ...(op.font && { font: op.font }),
      ...(op.color && { color: op.color }),
      ...(op.sizeScale !== undefined && { sizeScale: op.sizeScale }),
    })
  const removed = op.remove ? removeCaptions(project) : project
  if (op.cues)
    return addCaptionCues(removed, op.cues, op.style ?? 'classic', newId)
  return op.style ? restyleCaptions(removed, op.style) : removed
}
