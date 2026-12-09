import type { Asset, Project } from '@trimo/core'
import { Schema } from 'effect'
import { clipOpSchemas, handleClipOp, type ClipOp } from './clip-ops.ts'
import { extendedOpSchemas, handleExtendedOp } from './extended-ops.ts'
import { laneOpSchemas, handleLaneOp } from './lane-ops.ts'
import type { WireMediaRef } from './parts.ts'

export const EditOp = Schema.Union([
  ...clipOpSchemas,
  ...extendedOpSchemas,
  ...laneOpSchemas,
])
export type EditOp = typeof EditOp.Type
export type HandlerContext = {
  media: (ref: WireMediaRef) => Asset | undefined
  newId: () => string
}
const clipHandlers = {
  add_clip: handleClipOp,
  move_clip: handleClipOp,
  trim_clip: handleClipOp,
  split_clip: handleClipOp,
} satisfies Record<
  ClipOp['op'],
  (project: Project, op: ClipOp, context: HandlerContext) => Project
>
export const handleEditOp = (
  project: Project,
  op: EditOp,
  context: HandlerContext
): Project =>
  op.op === 'add_clip' ||
  op.op === 'move_clip' ||
  op.op === 'trim_clip' ||
  op.op === 'split_clip'
    ? clipHandlers[op.op](project, op, context)
    : op.op === 'add_filter_segment' ||
        op.op === 'update_filter_segment' ||
        op.op === 'set_track_muted' ||
        op.op === 'set_markers'
      ? handleLaneOp(project, op, context.newId)
      : handleExtendedOp(project, op, context.newId)
