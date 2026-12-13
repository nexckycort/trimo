import {
  DEFAULT_CUT_SNAP_TOLERANCE_US,
  DEFAULT_SILENCE_PADDING_US,
  removeSilences,
  snapCutsToBeats,
  type Project,
} from '@trimo/core'
import { Schema } from 'effect'
import { Id, TimeUs } from './parts.ts'

export const RemoveSilences = Schema.Struct({
  op: Schema.Literal('remove_silences'),
  assetId: Id,
  silences: Schema.Array(Schema.Struct({ startUs: TimeUs, endUs: TimeUs })),
  clipIds: Schema.optionalKey(Schema.Array(Id)),
  paddingUs: Schema.optionalKey(TimeUs),
})
export const SnapCutsToBeat = Schema.Struct({
  op: Schema.Literal('snap_cuts_to_beat'),
  toleranceUs: Schema.optionalKey(TimeUs),
})
export const roughCutSchemas = [RemoveSilences, SnapCutsToBeat] as const
export type RoughCutOp = (typeof roughCutSchemas)[number]['Type']

export const handleRoughCut = (
  project: Project,
  op: RoughCutOp,
  newId: () => string
): Project => {
  if (op.op === 'snap_cuts_to_beat')
    return snapCutsToBeats(
      project,
      op.toleranceUs ?? DEFAULT_CUT_SNAP_TOLERANCE_US
    )
  return removeSilences(
    project,
    {
      silences: { [op.assetId]: op.silences },
      paddingUs: op.paddingUs ?? DEFAULT_SILENCE_PADDING_US,
      ...(op.clipIds && { clipIds: op.clipIds }),
    },
    newId
  )
}
