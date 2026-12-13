import type { Asset, Project } from '@trimo/core'
import { Schema } from 'effect'
import { clipOpSchemas, handleClipOp } from './clip-ops.ts'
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
import { handleRoughCut, roughCutSchemas } from './rough-cut-ops.ts'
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
  ...roughCutSchemas,
])
export type EditOp = typeof EditOp.Type
export type HandlerContext = {
  media: (ref: WireMediaRef) => Asset | undefined
  newId: () => string
}
export const handleEditOp = (
  project: Project,
  op: EditOp,
  context: HandlerContext
): Project => {
  switch (op.op) {
    case 'add_clip':
    case 'move_clip':
    case 'trim_clip':
    case 'split_clip':
      return handleClipOp(project, op, context)
    case 'add_media':
    case 'update_clip':
    case 'duplicate_clip':
    case 'delete_item':
      return handleCoreOp(project, op, context.media, context.newId)
    case 'add_filter_segment':
    case 'update_filter_segment':
    case 'set_track_muted':
    case 'set_markers':
      return handleLaneOp(project, op, context.newId)
    case 'replace_media':
    case 'add_text':
    case 'update_text':
    case 'style_text_range':
    case 'set_captions':
      return handleTextMedia(project, op, context.media, context.newId)
    case 'set_keyframe':
    case 'remove_keyframe':
    case 'add_audio':
    case 'update_audio':
      return handleKeyAudio(project, op, context.media, context.newId)
    case 'split_audio':
    case 'add_overlay':
    case 'update_overlay':
    case 'set_canvas':
      return handleLaneMedia(project, op, context.media, context.newId)
    case 'set_clip_look':
    case 'set_transition':
    case 'set_clip_framing':
    case 'set_clip_animation':
      return handleLookTransition(project, op)
    case 'remove_silences':
    case 'snap_cuts_to_beat':
      return handleRoughCut(project, op, context.newId)
    default:
      return handleExtendedOp(project, op, context.newId)
  }
}
