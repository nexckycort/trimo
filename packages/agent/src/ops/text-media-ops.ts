import {
  addCaptionCues,
  addText,
  removeCaptions,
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
  text: Schema.optional(Schema.String),
  size: Schema.optional(Schema.Number),
  color: Schema.optional(Schema.String),
  background: Schema.optional(Schema.Boolean),
  font: Schema.optional(Schema.String),
  align: Schema.optional(Schema.Literals(['left', 'center', 'right'])),
  shadow: Schema.optional(Schema.Boolean),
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
  id: Schema.optional(Id),
  endUs: Schema.optional(TimeUs),
  x: Schema.optional(Schema.Number),
  y: Schema.optional(Schema.Number),
  size: Schema.optional(Schema.Number),
  color: Schema.optional(Schema.String),
  background: Schema.optional(Schema.Boolean),
  font: Schema.optional(Schema.String),
  align: Schema.optional(Schema.Literals(['left', 'center', 'right'])),
})
export const UpdateText = Schema.Struct({
  op: Schema.Literal('update_text'),
  textId: Id,
  text: Schema.optional(Schema.String),
  startUs: Schema.optional(TimeUs),
  endUs: Schema.optional(TimeUs),
  atUs: Schema.optional(TimeUs),
  style: Schema.optional(TextStyleSchema),
})
export const StyleTextRange = Schema.Struct({
  op: Schema.Literal('style_text_range'),
  textId: Id,
  start: Schema.Int,
  end: Schema.Int,
  font: Schema.optional(Schema.String),
  color: Schema.optional(Schema.String),
  sizeScale: Schema.optional(Schema.Number),
})
export const SetCaptions = Schema.Struct({
  op: Schema.Literal('set_captions'),
  remove: Schema.optional(Schema.Boolean),
  cues: Schema.optional(
    Schema.Array(
      Schema.Struct({ text: Schema.String, startUs: TimeUs, endUs: TimeUs })
    )
  ),
  style: Schema.optional(Schema.String),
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
      ...(op.font !== undefined && { font: op.font }),
      ...(op.align !== undefined && { align: op.align }),
    }
    const added = addText(project, op.id ?? newId(), op.startUs, op.text, style)
    const text = added.texts.at(-1)
    return op.endUs !== undefined && text
      ? trimText(added, text.id, 'end', op.endUs - text.endUs)
      : added
  }
  if (op.op === 'update_text') {
    const style: TextStyle = {
      ...(op.text !== undefined && { text: op.text }),
      ...(op.style?.size !== undefined && { size: op.style.size }),
      ...(op.style?.color !== undefined && { color: op.style.color }),
      ...(op.style?.background !== undefined && {
        background: op.style.background,
      }),
      ...(op.style?.font !== undefined && { font: op.style.font }),
      ...(op.style?.align !== undefined && { align: op.style.align }),
      ...(op.style?.shadow !== undefined && { shadow: op.style.shadow }),
    }
    const styled = Object.keys(style).length
      ? styleText(project, op.textId, style)
      : project
    const moved =
      op.startUs === undefined
        ? styled
        : moveText(styled, op.textId, op.startUs)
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
  return op.cues
    ? addCaptionCues(
        removed,
        op.cues,
        op.style === 'bold' || op.style === 'clean' ? op.style : 'classic',
        newId
      )
    : removed
}
