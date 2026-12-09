import type { Asset, Project } from '@trimo/core'
import { Schema } from 'effect'
import { clipOpSchemas, handleClipOp, type ClipOp } from './clip-ops.ts'
import { coreOpSchemas, handleCoreOp } from './core-ops.ts'
import { extendedOpSchemas, handleExtendedOp } from './extended-ops.ts'
import { keyAudioSchemas, handleKeyAudio } from './key-audio-ops.ts'
import { laneMediaSchemas, handleLaneMedia } from './lane-media-ops.ts'
import { laneOpSchemas, handleLaneOp } from './lane-ops.ts'
import {
  lookTransitionSchemas,
  handleLookTransition,
} from './look-transition-ops.ts'
import type { WireMediaRef } from './parts.ts'
import { textMediaSchemas, handleTextMedia } from './text-media-ops.ts'

export const EditOp = Schema.Union([
  ...clipOpSchemas,
  ...extendedOpSchemas,
  ...laneOpSchemas,
  ...coreOpSchemas,
  ...textMediaSchemas,
  ...keyAudioSchemas,
  ...laneMediaSchemas,
  ...lookTransitionSchemas,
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
    : op.op === 'add_media' ||
        op.op === 'update_clip' ||
        op.op === 'duplicate_clip' ||
        op.op === 'delete_item'
      ? handleCoreOp(project, op, context.media, context.newId)
      : op.op === 'add_filter_segment' ||
          op.op === 'update_filter_segment' ||
          op.op === 'set_track_muted' ||
          op.op === 'set_markers'
        ? handleLaneOp(project, op, context.newId)
        : op.op === 'replace_media' ||
            op.op === 'add_text' ||
            op.op === 'update_text' ||
            op.op === 'style_text_range' ||
            op.op === 'set_captions'
          ? handleTextMedia(project, op, context.media, context.newId)
          : op.op === 'set_keyframe' ||
              op.op === 'remove_keyframe' ||
              op.op === 'add_audio' ||
              op.op === 'update_audio'
            ? handleKeyAudio(project, op, context.media, context.newId)
            : op.op === 'split_audio' ||
                op.op === 'add_overlay' ||
                op.op === 'update_overlay' ||
                op.op === 'set_canvas'
              ? handleLaneMedia(project, op, context.media, context.newId)
              : op.op === 'set_clip_look' ||
                  op.op === 'set_transition' ||
                  op.op === 'set_clip_framing' ||
                  op.op === 'set_clip_animation'
                ? handleLookTransition(project, op)
                : handleExtendedOp(project, op, context.newId)
