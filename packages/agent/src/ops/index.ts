import type { Asset, Project } from '@trimo/core'
import { Schema } from 'effect'
import { clipOpSchemas, handleClipOp, type ClipOp } from './clip-ops.ts'
import type { WireMediaRef } from './parts.ts'

export const EditOp = Schema.Union([...clipOpSchemas])
export type EditOp = typeof EditOp.Type
export type HandlerContext = {
  media: (ref: WireMediaRef) => Asset | undefined
  newId: () => string
}
export const handlers = {
  add_clip: handleClipOp,
  move_clip: handleClipOp,
  trim_clip: handleClipOp,
  split_clip: handleClipOp,
} satisfies Record<
  ClipOp['op'],
  (project: Project, op: ClipOp, context: HandlerContext) => Project
>
