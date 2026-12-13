import { EditOp, PublicMediaRef } from '@trimo/agent'
import {
  ADJUSTMENT_KEYS,
  CAPTION_STYLE_IDS,
  EFFECT_KINDS,
  FILTER_KINDS,
  TEXT_TEMPLATES,
  TRANSITION_KINDS,
} from '@trimo/core'
import { Schema } from 'effect'
import { withReadableTimeSchema } from './readable-time.js'

export const SchemaInput = Schema.Struct({
  op: Schema.optionalKey(
    Schema.Literals(EditOp.members.map((member) => member.fields.op.literal))
  ),
})

export const getSchema = (op?: EditOp['op']) => {
  const operation = EditOp.members.find(
    (member) => member.fields.op.literal === op
  )
  if (operation) return { editOperation: schemaDocument(operation) }
  return {
    editOperation: schemaDocument(EditOp),
    filters: FILTER_KINDS,
    adjustments: ADJUSTMENT_KEYS,
    effects: EFFECT_KINDS,
    transitions: TRANSITION_KINDS,
    textStyles: TEXT_TEMPLATES.map((template) => template.id),
    captionStyles: CAPTION_STYLE_IDS,
  }
}

const schemaDocument = (schema: Schema.Top) => {
  const document = Schema.toJsonSchemaDocument(schema)
  return {
    ...readable(document.schema),
    ...(Object.keys(document.definitions).length > 0 && {
      $defs: {
        ...readable(document.definitions),
        ...('MediaRef' in document.definitions && {
          MediaRef: Schema.toJsonSchemaDocument(PublicMediaRef).schema,
        }),
      },
    }),
  }
}

const readable = (document: object) =>
  Object.fromEntries(
    Object.entries(document).map(([key, value]) => [
      key,
      withReadableTimeSchema(value),
    ])
  )
